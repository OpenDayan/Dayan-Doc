---
sidebar_position: 4
---

# 模拟器

Dayan 软件栈中与执行环境相关的两个核心子仓是 `rvtng-cmodel` 和 `npu-qemu`。前者负责张量指令仿真，后者负责标量核和整机模拟。两者组合后构成 `npu-setup` 的主要运行环境。

## 组件分工

| 组件 | 作用 |
| --- | --- |
| `npu-qemu` | 提供 RISC-V 标量前端和整机模拟环境 |
| `rvtng-cmodel` | 执行和解释 RVT 张量指令行为 |

在运行时，顶层脚本会以 `rvt_emulator <qemu> <qemu 参数...>` 的形式启动二者：`rvtng-cmodel` 负责张量指令行为，`npu-qemu` 承载 RISC-V 标量部分和机器级启动流程。

## npu-qemu

`npu-qemu` 是定制化的 QEMU 仓库，顶层脚本 `4.compile_qemu.sh` 会在其 `build/` 目录中执行 `../configure --target-list=riscv64-softmmu` 和 `make`。

### 顶层目录

这个仓库体量很大，日常使用时通常只需要关心：

| 路径 | 说明 |
| --- | --- |
| `build/` | 顶层脚本创建的构建目录 |
| `configure` | 构建配置入口 |
| `hw/`、`target/`、`system/` | QEMU 的核心功能目录 |
| `docs/` | QEMU 自带文档 |

## rvtng-cmodel

`rvtng-cmodel` 是 RVT 指令仿真器仓库。顶层脚本 `3.compile_emu.sh` 会在该目录中执行 `make clean` 和 `make`，再把可执行文件拷贝到 `bin/`。

### 顶层目录

| 路径 | 说明 |
| --- | --- |
| `emu/` | 仿真器核心实现 |
| `include/` | 头文件与接口定义 |
| `main/` | 仿真器入口程序 |
| `rvt64/` | RVT64 相关实现 |
| `utils/` | 辅助工具代码 |
| `bin/` | 构建后的可执行文件目录 |

### 使用方式

| 方式 | 说明 |
| --- | --- |
| 固定前端模式 | 在 `rvtng-cmodel` 子仓内直接启动 `./bin/rvt_emulator`，默认使用 QEMU 参数并等待调试器连接 |
| 自定义前端模式 | 手工传入 QEMU 可执行文件和前端模拟器参数 |

在 `npu-setup` 中，通常使用顶层脚本启动，而不是直接拼接完整参数，详见[环境构建](./environment)。
