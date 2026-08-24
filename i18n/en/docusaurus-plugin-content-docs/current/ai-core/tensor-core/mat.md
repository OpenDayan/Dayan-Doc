---
sidebar_position: 2
---

# 矩阵计算单元（NeoMat）

NeoMat 是 Dayan-Core 的矩阵计算单元（MAT），负责执行矩阵乘法和二维卷积。它不直接访问片外内存，而是在 URAM 中读取操作数、写回结果。URAM 是张量核内部共享的片上存储，用来暂存输入张量、权重和计算结果。

软件使用 NeoMat 时，先通过 DMA 或外部 URAM 访问接口把输入数据放入 URAM，再配置 MAT TCSR。TCSR 是 Tensor Control and Status Register，用来描述矩阵或卷积的形状、步长、数据类型和地址重排方式。配置完成后，软件只需要发射一条 MAT 计算指令，NeoMat 会在内部完成分块、读取、计算、累加和写回。计算阵列支持 FP8 和 BF16 输入，内部使用扩展精度累加格式保持部分和精度。

## 架构

![NeoMat 顶层结构](../../architecture/img/mat_top.png)

NeoMat 内部可以分为六个功能部分：

| 部分 | 职责 |
| --- | --- |
| 配置单元 | 保存 MAT TCSR 配置；为计算指令提供形状、步长、数据类型和地址重排参数 |
| 记分牌 | 记录 MAT 任务的发射和完成情况，用于等待或异步完成通知 |
| 任务生成 | 将一条 `mma/mm/conv2d/conv2da` 指令拆成后端可以执行的内部小任务 |
| 执行核 | 读取输入数据块，驱动矩阵计算阵列完成乘加，并保存中间结果 |
| 后处理 | 必要时读取旧 C/output，完成累加或直写，生成写回请求并产生最终完成信号 |
| URAM 访问 | 将内部读写请求转换成对 URAM 的实际访问，并应用地址重排配置 |

顶层 `MatTop` 负责把输入指令分成三类处理：配置指令更新 TCSR，同步指令等待此前任务完成，计算指令进入矩阵或卷积后端。矩阵乘法和二维卷积有不同的地址生成方式，但共享同一套计算阵列、后处理和 URAM 访问逻辑。

## 接口

| 接口 | 方向 | 说明 |
| --- | --- | --- |
| 指令请求 | 输入 | 张量指令，携带指令字和源寄存器数据；`rs1/rs2/rd` 通常作为 A/B/C 或 input/kernel/output 基地址 |
| 指令响应 | 输出 | TCSR 读取结果或阻塞等待响应 |
| 完成通知 | 输出 | 非阻塞完成事件，用于跨功能单元异步协调 |
| 完成脉冲 | 输出 | 一条 MAT 指令的最终输出写回完成 |
| URAM 读请求 0 | 输出 | 读取 A tile 或 input tile；需要累加时读取旧 C/output |
| URAM 读响应 0 | 输入 | 读口 0 的多通道返回数据 |
| URAM 读请求 1 | 输出 | 读取 B tile 或 kernel tile |
| URAM 读响应 1 | 输入 | 读口 1 的多通道返回数据 |
| URAM 写请求 | 输出 | 写回 C tile 或 output tile，携带写地址和字节使能 |
| URAM 写数据 | 输出 | 与写请求对应的 64 位粒度写数据 |
| URAM 写响应 | 输入 | 写完成确认，用于产生指令级 finish |

读口 0 同时服务 A/input 装载和需要旧值的 C/output 读取，读口 1 服务 B/kernel 装载，写口服务最终输出写回。地址进入 URAM 前会经过地址重排逻辑，用来按照 TCSR 中的 swizzle 参数调整访问分布，降低多个请求集中到同一存储分区的概率。

## 指令类型

NeoMat 接收的指令分为三类：

- **配置指令**：MAT TCSR 读写。在配置单元内部完成处理，不进入计算后端。
- **同步指令**：用于等待此前发射的 MAT 任务完成，或者产生异步完成通知。
- **计算指令**：经配置单元附加 TCSR 后进入任务生成路径。当前支持四种计算指令：

| 指令 | mode | 语义 | 路径 |
| --- | --- | --- | --- |
| `mma` | `000` | `C = C_old + A * B` | GEMM |
| `mm` | `001` | `C = A * B` | GEMM |
| `conv2d` | `010` | `O = Conv(I, K)` | Conv |
| `conv2da` | `011` | `O = O_old + Conv(I, K)` | Conv |

mode 字段直接编码上述四种计算操作。`mm/conv2d` 覆盖旧输出；`mma/conv2da` 读取旧 C/output，并把新计算结果累加到旧值上。

## 运行期配置

MAT TCSR（**Tensor Control and Status Register**）分成多组配置，计算指令通过指令字段选择其中一组。

| offset | 配置字段 | GEMM | Conv2d |
| --- | --- | --- | --- |
| 0 | `C` | `K` | `Ci` |
| 1 | `Wi` | / | input 宽度 |
| 2 | `Hi` | / | input 高度 |
| 3 | `Wo` | `M` | output 宽度 |
| 4 | `Ho` | / | output 高度 |
| 5 | `Wk` | / | kernel 宽度 |
| 6 | `Hk` | / | kernel 高度 |
| 7 | `Co` | `N` | output 通道数 |
| 8 | `WiStride` | A 行 stride | input W stride |
| 9 | `HiStride` | / | input H stride |
| 10 | `WkStride` | / | kernel W stride |
| 11 | `HkStride` | / | kernel H stride |
| 12 | `CoStride` | B 列 stride | kernel Co stride |
| 13 | `WoStride` | C 行 stride | output W stride |
| 14 | `HoStride` | / | output H stride |
| 15 | `ISwizzleMBS` | A swizzle | input swizzle |
| 16 | `KSwizzleMBS` | B swizzle | kernel swizzle |
| 17 | `OSwizzleMBS` | C swizzle | output swizzle |
| 18 | `DataType` | 张量数据类型编码 | 张量数据类型编码 |
| 19 | `ScaleWiStride` | A scale 行 stride | input scale W stride |
| 20 | `ScaleHiStride` | / | input scale H stride |
| 21 | `ScaleWkStride` | / | kernel scale W stride |
| 22 | `ScaleHkStride` | / | kernel scale H stride |
| 23 | `ScaleCoStride` | B scale 列 stride | kernel scale Co stride |
| 24 | `PadL` | / | 左侧 padding |
| 25 | `PadU` | / | 上侧 padding |
| 26 | `DilationW` | / | kernel W dilation |
| 27 | `DilationH` | / | kernel H dilation |
| 28 | `StrideW` | / | output 到 input 的 W 向 stride |
| 29 | `StrideH` | / | output 到 input 的 H 向 stride |
| 30 | `StrideDilationW` | / | dilation 后 kernel W 内存步长 |
| 31 | `StrideDilationH` | / | dilation 后 kernel H 内存步长 |

数据布局需要与地址生成约定一致。GEMM 中 A 和 C 按行连续存放（row-major），B 按列连续存放（column-major）；Conv2d 中输入张量和卷积核都按输入通道 `Ci` 连续存放，输出张量按输出通道 `Co` 连续存放。

## 分块模型

GEMM 路径把矩阵乘法视为：

```plain
C[M, N] = A[M, K] * B[K, N]
```

软件看到的是完整矩阵乘法，硬件会在内部把 M、N、K 三个方向拆成更小的数据块。A、B 数据块会被复用多次，C 数据块会在多个 K 分块上累加，最后再写回 URAM。

Conv2d 路径不会先在 URAM 中生成 im2col 矩阵，而是在读取 input 和 kernel 时直接算出对应地址，并把卷积计算映射到同一套矩阵计算阵列上：

| Conv 维度 | 内部矩阵乘视角 | 说明 |
| --- | --- | --- |
| `Ho` | 外层循环 | 每个 output 高度平面发起一组后端任务 |
| `Wo` | `M` | 对应输出宽度方向 |
| `Co` | `N` | 对应输出通道方向 |
| `Hk * Wk * Ci` | `K` | kernel 空间维和输入通道共同组成规约维 |

## 同步机制

NeoMat 使用指令级记分牌处理同步。记分牌可以理解成一个计数器：它记录已经发射了多少条 MAT 任务，以及已经完成了多少条。同步指令到来时，记分牌记录当时已经发射的任务数量，并在这些任务全部完成后再响应。

| 同步类型 | 响应路径 | 说明 |
| --- | --- | --- |
| 阻塞等待 | 指令响应 | 标量核暂停等待，直到此前 MAT 任务完成 |
| 异步通知 | 完成通知 | MAT 任务完成后向全局完成队列发送一个标记 |

## 执行流程

一条计算指令在 NeoMat 内的生命周期：

1. 张量核分发逻辑将 MAT 指令送入 `MatTop`，携带 A/B/C 或 input/kernel/output 的 URAM 基地址。
2. `MatTop` 根据指令字段选择 TCSR bank，读取形状、stride、swizzle、padding、dilation 和数据类型配置。
3. `MatTop` 将基地址和配置打包为统一的 `MatTask`，并根据 mode 标记具体操作类型、GEMM/Conv 路径和输出写回语义。
4. `MatTaskGen` 将任务送入 GEMM 或 Conv 子路径，生成 A/input load、B/kernel load、DPArray calc 和 post-process 命令。
5. Producer 分配 Tile Register，生成 URAM 读请求；`MatExec` 将返回数据写入 A/B Tile Register。
6. `MatConsumerTaskGen` 等待所需 A/B tile 就绪，并在需要写回时提前取得 `ppAlloc` credit，然后发射 `DPACalcCmd`。
7. `MatExec` 读取 A/B tile，驱动 DPArray，使用内部 C buffer 保存 K 维部分和；最后一个 K 分块或 `sK` 分组结束时输出 result。
8. `MatPostProcess` 根据 `clear` 决定是否读取旧 C/output，与 result 相加或直接写回，并把结果通过 URAM 写口提交。
9. 最后一次写响应返回后，`finish` 拉高；记分牌把该 MAT 指令计为提交完成。
