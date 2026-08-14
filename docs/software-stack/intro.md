---
sidebar_position: 1
---

# AI 软件栈概览

大衍开源 AI 软件栈包括：

- **张量指令集模拟器**：在软件层模拟 RVT 指令执行，评估指令集与编程模型。
- **系统软件**：驱动与运行时，封装 TCSR 配置、指令发射与同步（如 `tx_lsu_tcsr_write`、`tx_mat_mm`、`tx_*_sb_bar` 等接口，详见[微架构与编程模型](../architecture/overview)）。
- **编译工具链**：基于 **Triton** 的 AI 编译工具链，将主流神经网络模型编译为 RVT 指令。
- **配套工具**（规划中）：调试、优化、开发等工具。

## npu-setup 工作空间

`npu-setup` 将大衍相关的软件组件组织在一个统一工作空间中。顶层脚本负责初始化子模块、编译各子仓，并将常用产物汇总到 `bin/` 目录。

软件栈中的核心组件如下：

| 组件 | 作用 |
| --- | --- |
| `npu-kernels` | 提供张量指令测试程序和 kernel 示例 |
| `rvtng-cmodel` | 提供 RVT 张量指令仿真器 |
| `npu-qemu` | 提供标量核与整机模拟环境 |
| `npu-runtime` | 提供驱动封装、运行时接口和测试 |
| `npu-firmware` | 提供两套启动固件 |
| `llama.cpp` | 提供上层大模型推理示例 |

## 两条常用链路

### 张量指令测试链路

这条链路面向裸机测试和调试：

1. 初始化工作空间
2. 编译 `npu-kernels`
3. 编译仿真器和 QEMU
4. 编译固件
5. 启动仿真环境
6. 通过 GDB 连接调试

详见[环境构建](./environment)、[npu-kernels](./npu-kernels)与[模拟器](./simulator)。

### llama.cpp 集成链路

这条链路面向上层应用验证：

1. 先完成基础组件构建
2. 编译集成 NPU 后端的 `llama.cpp`
3. 启动仿真环境
4. 运行 `llama-cli`

详见 [llama.cpp](./llama-cpp)。

## 本章节内容

| 页面 | 内容 |
| --- | --- |
| [环境构建](./environment) | 顶层脚本、构建顺序、调试流程和 llama.cpp 运行方法 |
| [npu-kernels](./npu-kernels) | `npu-kernels` 的目录说明、构建产物和测试内容 |
| [模拟器](./simulator) | `rvtng-cmodel` 与 `npu-qemu` 的作用和使用场景 |
| [Runtime 与 Firmware](./runtime-firmware) | `npu-runtime` 与 `npu-firmware` 的作用和使用场景 |
| [llama.cpp](./llama-cpp) | `llama.cpp` 集成路径和推理示例入口 |

:::note 待补充
- Triton 编译工具链的接入与示例
- 模型部署流程
:::
