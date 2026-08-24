---
sidebar_position: 1
---

# 微架构与编程模型

本文从系统视角说明 Dayan-SoC 的张量执行结构，帮助读者理解：标量核如何发射张量任务，Dayan-Core 如何分流，URAM/DRAM 数据如何流动，软件如何同步。

## 微架构概览

![微架构概览](./img/rvtng-architecture.svg)

Dayan-SoC 由标量控制核 WiredRV、张量子系统 Dayan-Core、片上统一存储器 URAM、外部 DRAM/AXI 接口组成。WiredRV 运行普通控制程序，并发射 RVT 张量指令；Dayan-Core 接收张量指令后完成数据搬运、矩阵计算、向量计算和同步通知。

| 模块 | 作用 |
| --- | --- |
| WiredRV | 标量控制核，负责控制流、地址准备、TCSR 配置和张量指令发射。 |
| Dispatch | 张量指令分发器，将指令送到 DMA、MAT、VEC/VPU 或 Scoreboard。 |
| LSU/DMA | 数据搬运单元，负责 DRAM 与 URAM 之间的数据传入、传出，也支持 URAM 内搬运。 |
| MAT | 矩阵单元，执行矩阵乘法、矩阵乘加和二维卷积。 |
| VEC/VPU | 向量类计算单元，执行 RVT 规范中的向量类任务；本实现中主要对应 VPU 路径。 |
| URAM | 片上张量数据区，保存输入、中间结果和输出。 |
| Scoreboard | 完成事件队列，用于软件同步 DMA、MAT、VEC/VPU 等异步任务。 |
| AXI/TL | 外部访问接口。DMA 通过 AXI 访问外部内存，host 可通过 TL/AXI 窗口访问 URAM。 |

Dayan-SoC 可以理解为一个任务分发与执行子系统。标量核把张量指令送入 Dayan-Core，Dispatch 根据指令类型分发到对应功能单元。各功能单元通过 URAM 交换数据，执行完成后通过本地响应或 Scoreboard 事件通知标量核。

数据通路可以按三条主线理解：

1. **指令路径**：WiredRV 发射张量指令，Dispatch 分发到 DMA、MAT、VEC/VPU 或 Scoreboard。
2. **数据路径**：DRAM 数据经 DMA 进入 URAM，MAT/VEC/VPU 从 URAM 读取并写回结果。
3. **同步路径**：功能单元完成任务后，通过 `bar` 响应或 `produce/get.any` token 通知软件。

## 指令类型与分流机制

RVT 规范从软件可见功能上将张量指令分成几类。

| 指令类型 | 说明 |
| --- | --- |
| 配置与同步指令 | 配置 TCSR，或通过 Scoreboard 建立任务完成顺序。 |
| LSU/DMA 指令 | 发起 DRAM 与 URAM 之间的数据搬运。 |
| MAT 指令 | 发起矩阵乘法、矩阵乘加或卷积任务。 |
| VEC 指令 | 发起向量类计算任务。 |

本实现中，`InstDispatch` 将张量指令分流到四类主要路径。

| 分流路径 | 接收内容 | 说明 |
| --- | --- | --- |
| MAT | MAT 配置、MAT 同步、MAT 计算 | 对应矩阵和卷积类任务。 |
| DMA | DMA 配置、DMA 同步、DMA 搬运 | 对应 RVT 规范中的 LSU 数据搬运任务。 |
| VEC/VPU | VEC 配置、同步和计算 | 规范中的 VEC 路径在本实现中主要落到 VPU。 |
| Scoreboard | 全局完成事件查询 | 用于 `get.any` 一类全局同步指令。 |

各功能单元可以异步执行。需要返回寄存器结果的指令会通过响应仲裁返回 `instResp`；需要跨单元通知的完成事件会进入 Scoreboard。

## 外部接口

Dayan-SoC 在系统中主要暴露 AXI/TL 访问路径、外部内存路径和同步状态路径。软件侧只需要理解这些接口对应的用途，不需要关心内部握手细节。

| 接口 | 用途 |
| --- | --- |
| `s_axi` | host/front 访问入口，可访问 control 区域、URAM 窗口，也可进入外部地址路径。 |
| `m_axi` | DMA 访问外部 DRAM 的主接口。DMA 传入、传出数据最终走这条外部内存路径。 |
| `AXI/TL URAM window` | host 调试或初始化 URAM 的访问窗口，地址形式为 `0x0080_0000 + uram_offset`。 |
| `interrupt/status` | 完成、异常或控制相关通知入口。具体寄存器和中断连接由控制模块负责。 |

### 地址空间

Dayan-SoC 相关的主要地址区域如下。

| 区域 | 地址范围 | 说明 |
| --- | --- | --- |
| control | `0x0000_0000` – `0x003f_ffff` | 控制、debug、中断相关区域。 |
| core0 URAM | `0x0080_0000` – `0x008f_ffff` | 当前 core0 挂载到系统地址空间的 URAM 窗口。 |
| reserved URAM | `0x0080_0000` – `0x00bf_ffff` | 参数中预留的 URAM 总窗口。 |
| external memory | `>= 0x1000_0000` | 外部内存路径，最终连接到 `m_axi`。 |

URAM 对软件有三条访问路径。

| 场景 | 访问方式 |
| --- | --- |
| 程序正常运行 | DMA 将 DRAM 数据搬入或搬出 URAM；MAT/VEC 通过 GPR 中的 URAM offset 访问数据。 |
| host 调试或初始化 | host 通过 `0x0080_0000 + uram_offset` 直接读写 core0 URAM。 |
| 标量核直接访存 | WiredRV 标量核通过普通 load/store 指令访问 URAM 映射地址，用于小规模数据读写、状态检查、调试初始化或特殊控制流程。 |

## 软件可见接口

| 接口或状态 | 软件用途 |
| --- | --- |
| GPR | 通用寄存器，传递本次任务的源地址、目的地址和同步 token。 |
| TCSR | 张量控制状态寄存器，配置形状、步长、数据布局和运算参数。 |
| URAM | 片上张量数据区，供 DMA、MAT、VEC/VPU 访问。 |
| DRAM | 外部输入输出数据区，由 DMA 读写。 |
| Scoreboard | 异步完成通知队列，用于跨功能单元同步。 |

GPR 保存一次任务的基地址。TCSR 保存张量如何被遍历和解释。URAM 保存实际张量数据。

## 编程模型与同步

一次典型张量任务通常按以下步骤执行。

1. 配置 TCSR，写入张量形状、步长、布局和运算参数。
2. 发射 DMA 指令，将输入从 DRAM 搬入 URAM。
3. 等待 DMA 完成。
4. 发射 MAT 或 VEC 计算指令，在 URAM 上计算。
5. 等待计算完成。
6. 发射 DMA 指令，将结果从 URAM 搬回 DRAM。

DMA、MAT、VEC/VPU 是独立执行单元。跨单元依赖由软件同步。例如，MAT 读取 DMA 写入的 URAM 区域前，软件需要先确认 DMA 已完成。

| 同步方式 | 作用 |
| --- | --- |
| `bar` | 阻塞等待指定功能单元此前发射的任务完成。 |
| `produce` | 指定功能单元完成此前任务后，向全局完成队列投递 token。 |
| `get.any` | 从全局完成队列查询并取出一个完成 token。 |

`bar` 适合简单顺序流程。`produce/get.any` 适合多个任务并发执行时的软件调度。

### GEMM 示例

GEMM 是矩阵乘法任务。软件需要先把 A/B 矩阵搬入 URAM，再由 MAT 计算 C，最后把 C 搬回 DRAM。下面代码片段是关键配置示例，函数名以实际软件头文件为准。

1. 配置 A 矩阵传入。

```shell
tx_lsu_tcsr_write(A_IN, LSU_BLOCK, block_a);
tx_lsu_tcsr_write(A_IN, LSU_DIM, dim_a);
tx_lsu_tcsr_write(A_IN, LSU_SRC_STRIDE, A_DRAM_STRIDE);
tx_lsu_tcsr_write(A_IN, LSU_DST_STRIDE, A_URAM_STRIDE);
tx_lsu_dma_d2u(A_IN, A_DRAM, A_URAM);
```

2. 配置 B 矩阵传入。

```shell
tx_lsu_tcsr_write(B_IN, LSU_BLOCK, block_b);
tx_lsu_tcsr_write(B_IN, LSU_DIM, dim_b);
tx_lsu_tcsr_write(B_IN, LSU_SRC_STRIDE, B_DRAM_STRIDE);
tx_lsu_tcsr_write(B_IN, LSU_DST_STRIDE, B_URAM_STRIDE);
tx_lsu_dma_d2u(B_IN, B_DRAM, B_URAM);
```

3. 等待输入搬运完成。

```shell
tx_lsu_sb_bar();
```

4. 配置 MAT 矩阵乘法参数。

```shell
tx_mat_tcsr_write(GEMM, MAT_M, M);
tx_mat_tcsr_write(GEMM, MAT_N, N);
tx_mat_tcsr_write(GEMM, MAT_K, K);
tx_mat_tcsr_write(GEMM, MAT_DTYPE, DTYPE);
```

5. 发射矩阵乘法并等待完成。

```shell
tx_mat_mm(GEMM, A_URAM, B_URAM, C_URAM);
tx_mat_sb_bar();
```

6. 配置 C 矩阵传出。

```shell
tx_lsu_tcsr_write(C_OUT, LSU_BLOCK, block_c);
tx_lsu_tcsr_write(C_OUT, LSU_SRC_STRIDE, C_URAM_STRIDE);
tx_lsu_tcsr_write(C_OUT, LSU_DST_STRIDE, C_DRAM_STRIDE);
tx_lsu_dma_u2d(C_OUT, C_URAM, C_DRAM);
tx_lsu_sb_bar();
```

如果 host 需要直接检查 URAM 中的 `C_URAM`，可访问系统地址 `0x0080_0000 + C_URAM`。
