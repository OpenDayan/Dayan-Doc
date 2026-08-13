---
sidebar_position: 1
---

# 张量核顶层模块（Top）

Top 是 Dayan-Core 的顶层集成模块，负责连接外部指令接口、AXI4 访存接口、TileLink UH 从接口，以及内部的 MAT、DMA、VPU、Scoreboard 和 URAM 子模块。模块内部通过指令分发单元完成顶层指令译码与分派，通过计分牌管理单元收集各执行单元的完成信息，并通过 Neo2R1WURAM 统一提供片上 URAM 读写端口。

## Top 架构

![Top顶层架构](../../architecture/img/rvtng_top_block_diagram.svg)

### 功能部件职责

| 部分 | 职责 |
| --- | --- |
| 指令入口与响应汇聚 | 通过 `instReq` 接口接收张量指令，通过响应仲裁统一返回 `instResp` |
| 多执行单元分发 | 根据指令编码将请求分发到 MAT、DMA、VPU 或 Scoreboard，非法编码触发断言 |
| 共享 URAM 存储域 | 提供两组读端口和一组写端口，按端口切片连接 MAT、DMA、VPU 和 TileLink 访问路径 |
| Scoreboard 完成查询 | 汇聚 MAT、DMA、VPU 的完成事件，支持完成 token 查询和跨单元同步 |

## 接口

| 接口 | 方向 | 说明 |
| --- | --- | --- |
| 指令请求 | 输入 | 外部控制端向 Top 发送张量指令 |
| 指令响应 | 输出 | Top 返回 TCSR 读取结果、同步等待或执行单元响应 |
| 外部访存读/写请求 | 输出 | DMA 通过 AXI4 向外部 DRAM 或系统内存发起读写请求 |
| 外部访存读/写响应 | 输入 | 接收外部 DRAM 或系统内存返回的读数据和写完成响应 |
| 外部 URAM 读/写请求 | 输入 | 外部系统通过 TileLink UH 向 Top 发起 URAM 读写请求 |
| 外部 URAM 读/写响应 | 输出 | Top 通过 TileLink UH 返回 URAM 读数据或写完成响应 |

## 指令类型

### 张量扩展指令简介

Top 接收的张量扩展指令按功能分为 Scoreboard、DMA / LSU、MAT 和 VPU 四类。

| 指令类别 | 主要功能 | 在 Top 中的作用 |
| --- | --- | --- |
| Scoreboard | 产生完成 token、等待指定单元完成、非阻塞查询完成事件 | 建立 DMA、MAT、VPU 之间的数据依赖和同步关系 |
| DMA / LSU | 在 DRAM 与 URAM 之间或存储空间内部搬运数据，并支持 stride、padding、transpose、swizzle 等布局处理 | 作为数据进入计算单元和结果写回外部存储的通道 |
| MAT | 执行矩阵乘法、矩阵乘加、二维卷积和卷积累加 | 承担 GEMM、Conv2D 等高吞吐计算任务 |
| VPU | 执行逐元素运算、特殊函数、规约和数据类型转换 | 承担激活、归一化、Reduce、Convert 等后处理任务 |

### 完整计算流

四类指令在一个典型神经网络算子中的配合关系如下：

1. DMA d2u 将输入特征图、权重、常量等从 DRAM 搬入 URAM
2. Scoreboard / bar 确保 DMA 搬运完成
3. MAT 对 URAM 中的数据执行矩阵乘法或卷积
4. Scoreboard / bar 确保 MAT 计算完成
5. VPU 执行 ReLU、Add、Mul、Reduce、Convert 等后处理
6. Scoreboard / bar 确保 VPU 后处理完成
7. DMA u2d 将最终结果从 URAM 写回 DRAM
