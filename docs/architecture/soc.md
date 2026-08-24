---
sidebar_position: 2
---

# SoC 设计文档

> 本文档描述 `src/` 目录下 SoC 自身的设计实现。`deps/` 中的子模块（rocket-chip、AxiInfra、WiredRV/Dayan-Core、testchipip 等）作为外部 IP 引用，仅说明其接口与接入方式，不展开内部设计。

## 概述

Dayan-SoC 是一个以 **标量核 + 张量核 (Scalar + Tensor)** 异构结构为核心的片上系统，面向神经网络推理场景：

- **标量核 (Scalar Core)**：RISC-V 标量处理器，负责控制流、指令分发与中断处理。实现来自外部依赖 WiredRV（Dayan-Core 的标量部分）。
- **张量核 (Tensor Core)**：执行张量/矩阵/向量运算的加速核，通过自定义指令接口接收标量核下发的指令。实现来自外部依赖 rvt（Dayan-Core 的 `RVTNGTop`）。
- **控制子系统 (ControlBlock)**：基于 rocket-chip diplomacy 的 TileLink 子系统，集成 CLINT、Debug Module、BootROM、BootAddrReg、Error 设备等，提供标准的 RISC-V SoC 控制寄存器与调试能力。
- **SystemXbar**：自研 AXI 互联，统一调度 front / scalar / tensor / debug 多个主端口到 control / uram / ext 从端口的访问。

整个系统使用 **Chisel** 描述，经 FIRRTL/CIRCT 生成可综合 SystemVerilog，并通过 Verilator + DPI-C 进行 C++ 协同仿真。

### 关键特性

| 特性 | 说明 |
| --- | --- |
| 地址位宽 | 40 bit |
| 顶层结构 | 单核 (nCores = 1) |
| 主互联 | AXI (自定义 SystemXbar) + TileLink (ControlBlock / URAM) |
| 调试接口 | JTAG (Debug Module + DTM) |
| 启动方式 | BootROM (MSIP 中断唤醒) → BootAddrReg 跳转 |
| 仿真顶 | `TestRvtsoc`（含 DPI AXI Master/Slave） |
| FPGA/综合顶 | `RvtsocWrapper` |

## 整体架构

![SoC架构图](./img/dayan-soc.svg)

数据通路要点：

1. **外部/前端口 (s_axi, front)** 与 **Debug Module 的总线主** 作为系统 AXI 总线的主设备进入 `SystemXbar`。
2. **Scalar Core** 的 64-bit AXI 主口经 `AxiNarrowToWide` 升宽至 512-bit 后进入 `SystemXbar`。
3. **Tensor Core** 的 512-bit AXI 主口直接进入 `SystemXbar`。
4. `SystemXbar` 按地址将访问分发到三个从端口：
   - **control**：送入 `ControlBlock`（CLINT/Debug/ROM 等控制寄存器）。
   - **tensor (URAM)**：回送到 Tensor Core 的 AXI 从口，再经 `Axi2Tl` 转 TileLink 访问片上 URAM。
   - **ext**：外部存储器 (DDR)。
5. 标量核通过自定义 **tensorInst / tensorResp** 接口向张量核下发张量指令并接收响应。

## 顶层模块

顶层定义在 `src/main/scala/rvtsoc/top/`，提供三种顶层封装以适配不同场景。

### Rvtsoc（核心顶层）

`top/Rvtsoc.scala` —— SoC 的主体实现，所有模块在此例化与互连。

**对外端口：**

| 端口 | 方向 | 类型 | 说明 |
| --- | --- | --- | --- |
| `s_axi` | Slave | `ExtAxiBundle(frontAxip)` 512b | 前端 AXI 从口（外部主访问 SoC） |
| `m_axi` | Master | `ExtAxiBundle(extAxip)` 512b | 外部存储 AXI 主口 |
| `int` | — | `XDMAIOBundle` | 用户中断请求/应答（XDMA 风格） |
| `jtag` | Slave | `JTAGIO`（可选） | 调试 JTAG，由 `ExportDebug.jtag` 决定是否存在 |

**内部构成：**

- `ControlBlock`（LazyModule）：控制子系统。
- `SystemXbar`：系统 AXI 互联。
- `NpuCore`：标量+张量复合核（或当 `NpuCoreParamsKey` 为空时用 `blackbox.NpuCore` 占位）。
- `AxiNarrowToWide`：标量核 64b → 512b 升宽适配。

### RvtsocWrapper（FPGA / 综合顶层）

`top/Rvtsoc.scala` —— 为综合/FPGA 使用，在 `Rvtsoc` 外包一层：

- 将 `s_axi` 地址位宽截断为 32 bit、关闭 atomic；
- 透传 `m_axi`、`int`；
- `jtag` 端口悬空 (`DontCare`)。

构建目标：`make verilog-fpga`（`VERILOG_FPGA_TOP = RvtsocWrapper`）。

### TestRvtsoc（仿真顶层）

`top/TestRvtsoc.scala` —— 仿真专用顶层，在 `Rvtsoc` 基础上挂载 DPI 外设：

- `AXI4MasterDPI`：C++ 驱动的 AXI 主，经 `s_axi` 向 SoC 注入访存请求（加载程序/数据）。
- `AXI4SlaveDPI`：C++ 驱动的 AXI 从，接收 `m_axi` 的外部存储访问（后接 DRAMsim3 模型）。
- `SimJTAG`：JTAG 调试的仿真桥接。
- 通过 `ExtraFiles` 登记仿真所需的 C++ 源（`main.cpp`、`cliUtils.cpp`、`uram.cpp`）与头文件路径。

构建目标：`make`（`VERILOG_TOP = TestRvtsoc`）。

## NpuCore 复合核

定义在 `subsystem/NpuCore.scala`，封装一个标量核与一个张量核。

### 类层次

```
BaseScalarCore   (抽象 IO) ──▶ WiredrvCore (实际, deps/WiredRV)
                              └ blackbox.ScalarCore (占位)
BaseRvtngCore    (抽象 IO) ──▶ RvtngCore   (实际, deps/rvt = RVTNGTop)
                              └ blackbox.RvtngCore (占位)
BaseNpuCore      (抽象 IO) ──▶ NpuCore     (组合 Scalar + Tensor)
                              └ blackbox.NpuCore (占位)
```

- **`BaseScalarCore` / `BaseRvtngCore` / `BaseNpuCore`**：定义 SoC 侧统一 IO 契约，使内部核实现可替换（真实实现 ↔ 黑盒占位）。`BaseNpuCore` 标注为 `@instantiable` 并以 `@public` 暴露 `io`，支持 Chisel 层次化 API。
- **`NpuCore`**：依据配置选择实现：
  - `WiredrvParamsKey` 有值 → 用 `WiredrvCore`，否则 `blackbox.ScalarCore`；
  - `RvtngParamsKey` 有值 → 用 `RvtngCore`，否则 `blackbox.RvtngCore`。

### NpuCore IO

| 端口 | 说明 |
| --- | --- |
| `hartId` | 硬件线程 ID |
| `s_axi_tensor` | Tensor Core 的 AXI 从口（外部访问 URAM） |
| `m_axi_tensor` | Tensor Core 的 AXI 主口（512b） |
| `m_axi_scalar` | Scalar Core 的 AXI 主口（64b） |
| `scalar_int_in` | 标量核中断输入：`mtip/msip/meip/debug` |
| `tensor_int_out` | 张量核产生的中断（上送） |
| `time` | 64-bit `mtime` 有效时间戳 |

### 标量 ↔ 张量交互

`NpuCore` 内部将标量核的 `tensorInst`（`Decoupled[TensorInst]`）与张量核的 `instReq` 直连，`tensorResp` 与 `instResp` 直连：

```
ScalarCore.io.tensorInst ──▶ TensorCore.io.instReq
ScalarCore.io.tensorResp ◀── TensorCore.io.instResp
```

即标量核通过自定义指令 (custom instruction) 接口向张量核派发张量算子并回收结果。

### RvtngCore（张量核封装）

`subsystem/NpuCore.scala` 中 `RvtngCore` 完成两件事：

1. 例化 `RVTNGTop`（来自 `deps/rvt`），透传 `instReq/instResp` 与 `m_axi`。
2. 内部包含一个 **`Axi2Tl` LazyModule**：把 Tensor Core 的 AXI 从口 (`io.s_axi`) 转换为 TileLink，接入一个本地 `UramTlXbar`，其下挂：
   - **uramNode**：URAM 的 TL 管理节点（`IDEMPOTENT`，按序处理 `fifoId=Some(0)`）；
   - **error**：`TLError`，捕获越界地址 (`uramErrAddrSet`)。

注意张量核自身的 TL 主口 (`rvtng.tl`) 也接入同一个 `UramTlXbar`，因此 **URAM 可被张量核内部 DMA 与外部主（经 SystemXbar）共同访问**。

> AXI→TL 转换链路使用了 rocket-chip 的标准 diplomacy 节点：`AXI4IdIndexer → AXI4Fragmenter → AXI4UserYanker → AXI4ToTL → TLFIFOFixer → TLBuffer`。

### WiredrvCore（标量核封装）

`subsystem/WiredrvCore.scala` 例化 `WiredCore`（来自 `deps/WiredRV`），完成：

- 透传 `hartId`、中断 (`mtip/msip/meip/debug`)、`time`；
- 透传 `tensorInst/tensorResp` 自定义指令接口；
- 透传 AXI 主口 `m_axi`（要求核的 id 位宽 ≤ SoC 的 `scalarAxip.idBits`）；
- `inst.ready` 拉高、`clusterInterrupt` 拉低，`ramctl/dft` 悬空。

## ControlBlock 控制子系统

`subsystem/ControlBlock.scala` —— 基于 rocket-chip diplomacy 的 LazyModule，集中放置所有控制类 IP。

### AXI → TL 入口

`ControlBlock` 通过一个 AXI4 主节点 (`axiNode`) 接收 `s_axi`（来自 SystemXbar 的 `control` 端口），经转换链路接入内部 `TLXbar`：

```
axiNode → AXI4IdIndexer → AXI4Fragmenter → AXI4UserYanker
       → AXI4ToTL → TLWidthWidget → TLFIFOFixer → TLBuffer → xbar.node
```

### 集成的设备

| 设备 | 来源 | 说明 |
| --- | --- | --- |
| **CLINT** | rocket-chip | `CLINTKey`，提供 `mtime/mtip/msip`，地址 `0x20000` |
| **PLIC** | rocket-chip | `PLICKey`，当前默认配置 **已禁用**（见配置） |
| **BootROM** | rocket-chip `TLROM` | `BootROMLocated`，加载 `bootrom.rv64.img`，地址 `0x10000` |
| **BootAddrReg** | 自研 (`devices/BootAddrReg.scala`) | 软件可写的启动地址寄存器，地址 `0x1000` |
| **TLError** | rocket-chip | 错误设备，捕获非法地址 `errorAddrSet (0x3000)` |
| **Debug Module** | rocket-chip `TLDebugModule` | `DebugModuleKey`，含 `hasBusMaster`，可发起总线访问 |
| **DebugCustomXbar** | rocket-chip | DM 内部自定义 xbar |

### Debug 总线主口

当 Debug Module 启用 `sb2tl`（system bus）时，会暴露一个 AXI4 从节点 `debugAxiNode`（覆盖 `systemAddrSet`），作为 **debug master** 经 SystemXbar 的 `debug` 从端口进入系统 —— 即调试器可通过 JTAG 读写整个 SoC 地址空间。

### 中断汇聚

- **CLINT**：每核两个中断 `mtip` (timer) 与 `msip` (software)。
- **PLIC**：若启用，其 `intnode` 接收张量核中断源 `tensorIntNode`，输出 `meip`。
- **PLIC 禁用回退**：`meip` 直接取自 `tensor_ints_in`（即张量核上送的中断）。
- **Debug**：`debugIntrNodes` 经异步同步后向核提供 `debug` 中断。

最终在 `ControlBlockImpl` 中汇成每核的 `scalar_ints_out(mtip/msip/meip/debug)`。

### 地址表导出

`ControlBlockImpl` 在生成时遍历 diplomacy 边界，打印 `ControlBlock Address Map`，并通过 `ElaborationArtefacts.add("control-memmap.json", ...)` 导出 JSON 地址表（可在 `generated/<top>/` 下查看）。

## SystemXbar 系统互联

`subsystem/AxiXbar.scala` —— 基于 `deps/AxiInfra` 的 `BaseAxiXbar` 自研的 AXI 互联。

| 类 | 职责 |
| --- | --- |
| `AxiXbar` | 直接继承 `BaseAxiXbar`，要求所有主从端口数据位宽一致，匹配函数由外部 `slvMatchersSeq` 提供 |
| `FlexAxiXbar` | 在 `AxiXbar` 之上封装：允许上下游数据位宽不同，自动在从端口插入 `AxiWideToNarrow` / `AxiNarrowToWide` 适配器；生成时打印地址映射 |
| `SystemXbar` | `FlexAxiXbar` 的系统级实例化，匹配函数用 `mstPortParams.map(_.addr.test)`（按地址段路由） |

**Slave 端口（输入主设备）：** `front`、`scalar`（经升宽）、`tensor`、`debug`（可选）

**Master 端口（输出从设备）：** `control`、`tensor`(→URAM)、`ext`(→外部存储)

每个端口均带 `Some(AsyncQueueParams())`，即跨时钟域异步队列，支持 SoC 各模块处于不同时钟域。

SystemXbar 按 master 端口的地址段（`AddressParams.test`）匹配并路由：

- `control` 段 `0x0000_0000 – 0x0040_0000` → ControlBlock
- `tensor/URAM` 段 `0x0080_0000 – 0x00c0_0000` → Tensor Core AXI 从口
- `ext` 段 `0x0100_0000 – 0x100_0000_0000` → 外部存储

> 设计约束：`frontAxip.dataBits == tensorAxip.dataBits`（均为 512b），由 `Rvtsoc` 中 `require` 校验。

## 地址映射

完整物理地址空间（40 bit），定义于 `subsystem/XbarParams.scala`。

### 顶层地址段

| 区域 | 起始地址 | 结束地址 | 大小 | 说明 |
| --- | --- | --- | --- | --- |
| Control | `0x0000_0000` | `0x0040_0000` | 4 MB | 控制寄存器子系统 |
| URAM | `0x0080_0000` | `0x0090_0000` | 1 MB | 片上张量 SRAM（1 MB/core） |
| URAM TL Error | `0x00c0_0000` | — | — | URAM 越界错误捕获 |
| External Mem | `0x8000_0000` | `0x10_0000_0000` | ~64 GB | 外部 DDR |

### Control 子区域（ControlBlock 内）

| 设备 | 地址 | 大小 | 权限 |
| --- | --- | --- | --- |
| debug-controller | `0x0000` | 4 KB | R/W/X |
| boot-address-reg | `0x1000` | 4 KB | R/W |
| interrupt-handler | `0x2000` | 512 B | R/W（`intrHandlerBase`） |
| error-device | `0x3000` | 4 KB | R/W/X/A（`errorBase`） |
| rom (BootROM) | `0x10000` | 64 KB | R/X |
| clint | `0x20000` | 64 KB | R/W |
| plic | — | — | （条件编译，当前禁用） |

> 上述子区域由 diplomacy 自动绑定，准确值见 `generated/<top>/Rvtsoc.control-memmap.json`。

## AXI 参数与位宽转换

AXI 参数集中于 `subsystem/XbarParams.scala` 的 `XbarParams`：

| 端口 | addrBits | idBits | dataBits |
| --- | --- | --- | --- |
| front | 40 | 6 | 512 |
| scalar | 40 | 5 | 64 |
| tensor | 40 | 9 | 512 |
| uram | 40 | extIdBits (=11) | 256 |
| control | 40 | extIdBits (=11) | 64 |
| ext | 40 | extIdBits (=11) | 512 |

其中 `extIdBits = tensorIdBits + log2Ceil(4) = 9 + 2 = 11`，为多主 ID 空间留余量。

**位宽转换**（来自 `deps/AxiInfra`）：

- `AxiNarrowToWide`：scalar 64b → 512b（`Rvtsoc` 中例化为 `scalarAxiNtoW`，并发度 2）。
- `FlexAxiXbar` 在从端口侧按需自动插入 `AxiWideToNarrow` / `AxiNarrowToWide`。

> `ExtAxiBundle` / `AxiBundle` / `AxiParams` / `PortParams` 均来自 `deps/AxiInfra`（包名 `xs.infra.axi`）。

## 中断系统

`devices/IntrParams.scala`：

```
nInterrupts   = 32
intrGroupSize = 32   → 中断分组数 = nInterrupts / intrGroupSize = 1
```

### 用户中断 (XDMAIOBundle)

顶层 `int` 端口为 `XDMAIOBundle(numGroups)`，含 `usr_irq_req`（输出）与 `usr_irq_ack`（输入），形态类似 XDMA 的 MSI 中断。当前 `ControlBlockImpl` 中 `io.usr_int <> DontCare`，**该外部用户中断通道尚未在内部控制子系统内接入**，仅在仿真顶层将 `usr_irq_ack` 拉低。

### 核内中断路径

```
CLINT.mtip/msip ──▶ scalar_ints_out ──▶ ScalarCore
Debug  interrupt ──▶ scalar_ints_out ──▶ ScalarCore
TensorCore int ───▶ tensor_ints_in ──▶ (PLIC? meip : 直连) ──▶ ScalarCore
```

- `mtime` 时间戳由 CLINT 提供并上送给 `NpuCore.io.time`。
- `RtcPeriodKey = 1000`：CLINT 的 RTC 分频（每 1000 周期一个 `rtcTick`）。

## 设备

### BootAddrReg

`devices/BootAddrReg.scala` —— 一个 TL 寄存器节点（`TLRegisterNode`），为每个 hart 提供软件可写的 64-bit 启动地址寄存器（高低两半各 32 bit），复位默认 `0x80000000`（DRAM 基址）。BootROM 在收到 MSIP 唤醒后读取该寄存器作为 `mepc`，实现可配置的程序入口跳转。

### AXI4MasterDPI / AXI4SlaveDPI（仿真用）

`devices/AXI4MasterDPI.scala` / `devices/AXI4SlaveDPI.scala` —— 仿真专用的 AXI DPI-C 桥，仅用于 `TestRvtsoc`：

- `AXI4MasterDPI`：将 AXI 各通道（AW/W/B/AR/R）拆分为多个内联 SystemVerilog 模块，每个调用一个 `*_tick` DPI-C 函数，由 C++ 端 (`axi4master.cpp`) 驱动，向 SoC `s_axi` 注入事务。
- `AXI4SlaveDPI`：对称地从口实现，由 C++ 端 (`ddr4.cpp` / DRAMsim3) 响应 `m_axi` 的外部访存。
- `AXI4SlaveDPILegacy`：兼容旧版 `rvtng.bus.DPIAXI4` 的实现。

两者均通过 `ExtraFiles.add(...)` 登记 C++ 源与头文件路径，最终汇入仿真 filelist。

## 配置系统 (CDE)

使用 rocket-chip 的 **CDE (Configuration Description Engine)**，所有可配置项以 `Field` + `Config` 片段组合。

`config/RvtsocConfig.scala`：

```
RvtsocConfig = NpuCoreConfig ++ WiredrvConfig ++ RvtngConfig ++ BaseConfig

BaseConfig    = MaxHartIdBits(2) ++ WithClockGateModel ++ XbarConfig ++ ControlBlockConfig ++ NpuROMConfig
NpuCoreConfig = NpuCoreParamsKey := Some(NpuCoreParams())
```

**算力指标**（`RvtsocConfig` 对应配置，时钟 1 GHz）：

| 精度 | 峰值算力 |
| --- | --- |
| FP8 | 4 TFLOPS/GHz |
| BF16 | 2 TFLOPS/GHz |

| Config 片段 | 关键设置 |
| --- | --- |
| `XbarConfig` | `XbarParams()` 默认地址/位宽 |
| `WiredrvConfig` | `WiredrvParamsKey := Some(CoreParams(...))`，并设 `scalarDataBits=64` |
| `RvtngConfig` | `RvtngParamsKey := Some(RvtngParams(...))`（mat/vec/dma/vpu 参数） |
| `ControlBlockConfig` | CLINT `0x20000`、`BootAddrReg=0x80000000`、`IntrParams()`、Debug(hasBusMaster)、`ExportDebug=JTAG`、`RtcPeriod=1000`。**PLIC 当前被注释禁用** |
| `NpuROMConfig` | BootROM 内容 = `bootrom.rv64.img`，`hang=0x10000` |
| `NpuCoreConfig` | 启用 `NpuCoreParams`（使用真实 `NpuCore` 而非黑盒） |

关键参数对象：

- **`XbarParams`** (`subsystem/XbarParams.scala`)：所有 AXI 参数与地址区间，是互联设计的单一事实源。
- **`RvtngParams`** (`config/RvtngConfig.scala`)：张量核的 mat/vec/dma/vpu 参数及 TL 总线参数（256b 数据、`sourceBits=uramIdBits+1`）。
- **`IntrParams`** (`devices/IntrParams.scala`)：中断数量与分组。
- **`BootAddrRegParams`**：启动地址寄存器配置。
- **`NpuCoreParams`** (`subsystem/NpuCoreParams.scala`)：仅作为启用真实 `NpuCore` 的标记。

## 时钟与复位

- 顶层 `Rvtsoc` 为同步 `Module`，使用默认 `clock` / `reset`。
- `SystemXbar` 用 `withReset(reset.asAsyncReset)` 包裹，配合各端口的 `AsyncQueueParams()` 支持跨时钟域。
- Debug 子系统通过 `Debug.connectDebugClockAndReset` 处理独立调试时钟域；`DebugTransportModuleJTAG` 使用 JTAG 的 `TCK`。
- CLINT 的 RTC 由本地计数器 `Counter(true.B, RtcPeriod)` 生成 `rtcTick`。

## BootROM

`src/main/resources/bootrom/` —— 汇编启动代码，链接到 ROM 基址 `0x10000`。

启动流程（`bootrom.S`）：

1. `_start`：hart 0 通过 CLINT (`0x20000`) 的 MSIP 寄存器唤醒其他 hart（当前单核，实际仅 hart 0）。
2. `_hang`（复位向量）：设置 `mtvec`、清 `mideleg`、仅使能 MSIP 中断 (`mie`)，随后 `wfi` 自旋，**等待外部串口加载程序并通过 MSIP 中断唤醒**。
3. 收到 MSIP 后跳转 `boot_core_hart0`：读 `BootAddrReg (0x1000)` 取程序入口，写入 `mepc`，`mret` 进入用户程序。

提供 `bootrom.rv32.*` 与 `bootrom.rv64.*` 两套镜像（img/dump），默认使用 rv64。

## 仿真与构建流程

### 生成 SystemVerilog

`Main.scala` —— elaboration 入口，参数 `top` / `config` / `repl-seq-mem`：

- 反射加载 `rvtsoc.config.<config>` 与 `rvtsoc.top.<top>`；
- 经 `ChiselStage.emitSystemVerilog` + FIRRTL (firtool) 输出至 `generated/<top>/`；
- firfloor 选项：`--split-verilog --preserve-aggregate=vec --preserve-values=named --strip-debug-info` 等；
- 生成 `filelist.f` / `includelist.f`，并把 `ExtraFiles` 登记的额外源/路径追加进去。

| 命令 | top | 产物 |
| --- | --- | --- |
| `make` / `make verilog` | `TestRvtsoc` | `generated/TestRvtsoc/` |
| `make verilog-fpga` | `RvtsocWrapper` | `generated/RvtsocWrapper/` |

### 仿真

`makefile` + `sim/CMakeLists.txt` 驱动 Verilator：

```bash
make sim-config     # 生成 RTL + cmake 配置 (Verilator, FST, 线程数)
make sim -j         # 编译并运行 sim/TestRvtsoc
```

- 仿真可执行 `sim/build/TestRvtsoc`，C++ 主程序在 `src/main/csrc/TestRvtsoc/main.cpp`；
- 外设模型：DRAMsim3（DDR，`ddr4.cpp`）、URAM（`uram.cpp`）、AXI 主驱动（`axi4master.cpp`）；
- 波形：`sim/logs/*.fst`；
- 依赖：FUSE3、zstd、zlib、spdlog、dotenv（用于 FUSE 虚拟文件系统挂载等高级特性）。

### 依赖管理

```bash
make deps   # 执行 scripts/update-submodules.py，拉取/对齐 deps/ 下子模块
```

## 源文件清单

```
src/main/scala/rvtsoc/
├── Main.scala                      # elaboration 入口 (ChiselStage)
├── top/
│   ├── Rvtsoc.scala                # Rvtsoc / RvtsocWrapper 顶层
│   └── TestRvtsoc.scala            # 仿真顶层 (DPI AXI + SimJTAG)
├── subsystem/
│   ├── AxiXbar.scala               # AxiXbar / FlexAxiXbar / SystemXbar
│   ├── ControlBlock.scala          # 控制子系统 (CLINT/PLIC/Debug/ROM/Error)
│   ├── NpuCore.scala               # NpuCore / BaseScalarCore / RvtngCore / Axi2Tl
│   ├── NpuCoreParams.scala         # NpuCoreParams 标记
│   ├── WiredrvCore.scala           # 标量核 (WiredRV) 封装
│   └── XbarParams.scala            # AXI 参数与地址映射
├── devices/
│   ├── AXI4MasterDPI.scala         # 仿真 AXI 主 (DPI)
│   ├── AXI4SlaveDPI.scala          # 仿真 AXI 从 (DPI)
│   ├── BootAddrReg.scala           # 启动地址寄存器
│   └── IntrParams.scala            # 中断参数
├── config/
│   ├── RvtsocConfig.scala          # Config 组合 (BaseConfig/ControlBlock/NpuROM/...)
│   ├── RvtngConfig.scala           # 张量核参数
│   └── WiredrvConfig.scala         # 标量核参数
├── blackbox/NpuCore.scala          # 黑盒占位 (NpuCore/ScalarCore/RvtngCore)
└── utils/ExtraFiles.scala          # 仿真 filelist/includelist 收集器

src/main/csrc/                      # 仿真 C++ (TestRvtsoc 主程序 + DPI 外设)
src/main/resources/bootrom/         # BootROM 汇编/镜像/linker 脚本
```

## 外部依赖 (deps)

以下子模块作为外部 IP 接入，**其内部设计不在本文档范围**。仅列出在本 SoC 中的角色：

| 依赖 | 包名 / 关键符号 | 在 SoC 中的角色 |
| --- | --- | --- |
| **rocket-chip** | `freechips.rocketchip.*` | TileLink/AXI4 diplomacy 框架、CLINT、PLIC、Debug Module、TLROM、寄存器映射、地址表生成、SimJTAG 等 |
| **rocket-chip-blocks** | — | rocket-chip 配套 IP 块 |
| **testchipip** | — | 测试/调试相关 IP（如 `WithClockGateModel`） |
| **AxiInfra** | `xs.infra.axi.*` | AXI 基础设施：`BaseAxiXbar`、`AxiNarrowToWide`、`AxiWideToNarrow`、`ExtAxiBundle`/`AxiBundle`/`AxiParams`/`PortParams` |
| **WiredRV** (Dayan-Core) | `wiredrv.WiredCore` / `wiredrv.CoreParams` | 标量核实现（经 `WiredrvCore` 封装） |
| **rvt** (Dayan-Core) | `rvtng.top.RVTNGTop`、`rvtng.bus.*`、`rvtng.utils.PartialAssign` | 张量核实现 + 自定义指令/总线类型（经 `RvtngCore` 封装） |
| **difftest** | — | 协同仿真/Difftest 比对支持 |

> SoC 侧通过 `subsystem/utils.scala` 中的连接辅助函数（`connectAxi` / `connectTl`）在 rocket-chip 的 `AXI4Bundle`/`TLBundle`、AxiInfra 的 `xs.infra.axi.AxiBundle` 与 rvt 的 `rvtng.bus.*` 三套类型之间做逐字段适配。
