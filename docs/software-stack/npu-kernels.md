---
sidebar_position: 3
---

# npu-kernels

`npu-kernels` 是 Dayan 软件栈中的张量测试程序仓库，主要用于生成裸机测试 ELF、组织 kernel 示例，以及验证 RVT 指令和基础算子是否工作正常。

## 主要作用

这个子仓承担三类工作：

| 类别 | 说明 |
| --- | --- |
| 指令测试 | 验证 load/store、TCSR、矩阵计算等基础能力 |
| kernel 示例 | 提供常见张量算子的实现 |
| 调试入口 | 为仿真器和 GDB 提供可执行测试程序 |

顶层脚本 `2.compile_kernels.sh` 会进入这个目录执行 `make clean` 和 `make`，再把产物拷贝到 `npu-setup/bin/`。

## 目录说明

`npu-kernels` 顶层常见目录如下：

| 路径 | 说明 |
| --- | --- |
| `include/` | 公共头文件、指令定义和辅助声明 |
| `kernel/` | kernel 实现和相关测试源码 |
| `libs/` | 裸机运行所需的基础库、启动和链接支持 |
| `test_instructions/` | 指令级测试程序 |
| `test_trace/` | trace 驱动的测试与示例 |
| `tools/` | 辅助脚本和工具 |

除目录外，`Makefile` 负责组织构建，`NPULinker.py` 用于把 RISC-V ELF 转成后续工具流使用的描述文件。

## 构建方式

仓库自带 README 给出了两种常见构建方式：

| 方式 | 命令 | 用途 |
| --- | --- | --- |
| RISC-V 目标构建 | `make clean && make` | 生成面向目标环境的测试程序 |
| 本地 x64 构建 | `make clean && EMU=1 make` | 在本地 Linux 环境中快速调试 |

在 `npu-setup` 中，通常不直接手工进入该目录构建，而是通过顶层脚本统一触发，详见[环境构建](./environment)。

## 产物

顶层脚本执行后，拷贝到 `npu-setup/bin/` 的输出为：

| 产物 | 说明 |
| --- | --- |
| `bin/kernels_pack.elf` | 打包后的裸机测试程序 |
| `bin/kernels_pack.elf.objdump` | 反汇编结果，便于调试 |

这些产物会被后续的仿真器启动脚本直接引用。此外，`npu-kernels` 自身构建目录还会生成 `workspace/npu-kernels/bin/kernels_pack.packed.c`，供 runtime 测试和 llama.cpp 集成构建时链接使用。

## 测试内容

裸机测试程序主要用于验证张量指令链路是否正常，不用于说明上层应用功能。除顶层生成的 `kernels_pack.elf` 外，当前仓库还包含 `test_instructions/` 和 `test_trace/` 两类主机侧测试入口：前者用于组织指令级测试；后者通过 `trace` 数据驱动算子级测试，已覆盖 `add`、`dup`、`get_rows`、`matmul`、`mul`、`permute`、`rms_norm`、`rope`、`set_rows`、`silu`、`softmax` 等 trace 驱动用例。
