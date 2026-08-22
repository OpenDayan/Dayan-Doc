---
sidebar_position: 1
---

# 项目指引

项目仓库统一位于 [OpenDayan](https://github.com/OpenDayan/)。

## 硬件实现仓库

| 仓库 | 主要职责 | 
| --- | --- | 
| [`Dayan-extension-spec`](https://github.com/OpenDayan/Dayan-extension-spec) | RVT 张量扩展规范、指令模型与生成/检查工具。 | 
| [`Dayan-Core`](https://github.com/OpenDayan/Dayan-Core) | Dayan 张量核的 Chisel 实现，覆盖矩阵、向量、DMA 等张量执行能力。 | 
| [`WiredRV`](https://github.com/OpenDayan/WiredRV) | Chisel 实现的 RISC-V 标量控制核。 |
| [`AxiInfra`](https://github.com/OpenDayan/AxiInfra) | AXI 重排序、缓冲、位宽转换、跨时钟与互连等基础 IP。 |
| [`Dayan`](https://github.com/OpenDayan/Dayan) | 顶层 SoC 集成仓库，将标量核、张量核、AXI 互连、控制与仿真环境组合起来。 |
| [`Dayan-FPGA`](https://github.com/OpenDayan/Dayan-FPGA) | AXVU13P 板卡的 Vivado 工程。 |

### `Dayan` 的直接子模块

`Dayan` 的 `.gitmodules` 明确列出以下直接依赖：

- `deps/rvt` → `Dayan-Core`
- `deps/WiredRV` → `WiredRV`
- `deps/AxiInfra` → `AxiInfra`
- `deps/difftest` → `difftest`
- `rocket-chip`、`testchipip`、`rocket-chip-blocks` 等 SoC 支撑组件


## 软件、仿真与应用仓库

| 仓库 | 主要职责 |
| --- | --- |
| [`Dayan-Setup`](https://github.com/OpenDayan/Dayan-Setup) | 统一工作空间和编号脚本，负责初始化、构建、启动仿真和 GDB 调试。 |
| [`Dayan-ops`](https://github.com/OpenDayan/Dayan-ops) | 裸机张量算子、指令测试和 kernel 示例。 |
| [`Dayan-EMU`](https://github.com/OpenDayan/Dayan-EMU) | RVT 张量指令仿真器。 |
| [`QEMU`](https://github.com/OpenDayan/QEMU) | 提供标量核与整机模拟环境。 |
| [`Dayan-Firmware`](https://github.com/OpenDayan/Dayan-Firmware) | 启动固件，提供带 Runtime 与不带 Runtime 的两套 bootrom。 |
| [`Dayan-Runtime`](https://github.com/OpenDayan/Dayan-Runtime) | 提供驱动封装、运行时接口和测试 |
| [`llama.cpp`](https://github.com/OpenDayan/llama.cpp) | 集成 Dayan NPU 后端的上层大模型推理示例。 |

`Dayan-Setup` 的 `.gitmodules` 中，上述组件分别以 `workspace/npu-qemu`、`workspace/rvtng-cmodel`、`workspace/npu-kernels`、`workspace/npu-firmware`、`workspace/npu-runtime`、`workspace/llama.cpp` 出现。

## 验证与支撑仓库

| 仓库 | 主要职责 |
| --- | --- |
| [`difftest`](https://github.com/OpenDayan/difftest) | RISC-V 硬件差分测试与协同仿真框架。 |
| [`riscv-tests`](https://github.com/OpenDayan/riscv-tests) | 上游 RISC-V 处理器单元测试集合。 |
| [`DRAMsim3`](https://github.com/OpenDayan/DRAMsim3) | 周期级 DRAM 时序和内存控制器模型。 |
