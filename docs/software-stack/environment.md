---
sidebar_position: 2
---

# 环境构建

本文档说明 `npu-setup` 顶层脚本的职责，以及推荐的构建、调试和运行顺序。

## 使用前提

开始前需要先安装以下依赖：

- 构建工具：`make`、`cmake`、`ninja-build`、`g++`、`git`、`pkg-config`、`ccache`
- 调试工具：`gdb-multiarch`
- Python 相关依赖：`python3-venv`、`tomli`
- 系统库和工具：`libglib2.0-dev`、`libfuse3-dev`、`fuse3`、`curl`、`xz-utils`
- RISC-V 交叉编译工具链：`riscv64-unknown-elf-*`

如果交叉工具链没有加入 `PATH`，`npu-kernels` 和 `npu-firmware` 无法正常编译。

## 顶层脚本

`npu-setup` 根目录中的脚本按编号组织：

| 脚本 | 作用 |
| --- | --- |
| `1.init_repo.sh` | 创建 `workspace/` 并执行 `git submodule update --init` 初始化子模块 |
| `2.compile_kernels.sh` | 编译 `npu-kernels` 并导出测试 ELF |
| `3.compile_emu.sh` | 编译 `rvtng-cmodel` |
| `4.compile_qemu.sh` | 编译 `npu-qemu` |
| `5.compile_firmware.sh` | 编译两套 bootrom 固件 |
| `6.0.run_emu_noruntime.sh` | 启动无 runtime 的调试环境 |
| `6.1.run_gdb_noruntime.sh` | 用 GDB 连接无 runtime 环境 |
| `6.0.run_emu.sh` | 启动带 runtime 的调试环境 |
| `6.1.run_gdb.sh` | 用 GDB 连接带 runtime 环境 |
| `7.compile_llama.cpp.sh` | 编译带 NPU 后端的 `llama.cpp` |
| `8.0.run_emu.sh` | 启动不等待调试器的仿真环境 |
| `8.1.run_llama.cpp.sh` | 启动 `llama-cli` 推理示例 |
| `clean.sh` | 清理顶层和各子仓构建产物 |

## 基础构建顺序

推荐的基础构建顺序如下：

```bash
./1.init_repo.sh
./2.compile_kernels.sh
./3.compile_emu.sh
./4.compile_qemu.sh
./5.compile_firmware.sh
```

这些脚本执行完成后，常用产物会被拷贝到 `bin/`。

## 常用产物

| 产物 | 用途 |
| --- | --- |
| `bin/kernels_pack.elf` | 裸机测试程序 |
| `bin/kernels_pack.elf.objdump` | 对应反汇编结果 |
| `bin/rvt_emulator` | RVT 仿真器 |
| `bin/dl-riscv64` | QEMU 模拟器 |
| `bin/bootrom-noruntime.elf` | 无 runtime 启动固件 |
| `bin/bootrom.elf` | 带 runtime 启动固件 |
| `bin/llama-cli` | llama.cpp 推理可执行文件 |

## 裸机调试流程

### 无 runtime 模式

无 runtime 模式用于直接加载 `kernels_pack.elf`，适合单算子测试和指令级调试。

先启动仿真器：

```bash
./6.0.run_emu_noruntime.sh
```

该脚本会加载：

- `bin/rvt_emulator`
- `bin/dl-riscv64`
- `bin/bootrom-noruntime.elf`
- `bin/kernels_pack.elf`

同时通过 `-S -s` 等待 GDB 连接。

然后在另一个终端运行：

```bash
./6.1.run_gdb_noruntime.sh
```

该脚本会连接 `localhost:1234`，并默认在 `kernel_add_fp32` 处下断点。

### runtime 模式

如果需要观察 runtime 参与后的流程，可使用：

```bash
./6.0.run_emu.sh
./6.1.run_gdb.sh
```

这组脚本会改用 `bin/bootrom.elf`。

## llama.cpp 运行流程

完成基础构建后，执行：

```bash
./7.compile_llama.cpp.sh
```

该脚本会：

- 重新编译一次 `npu-kernels`
- 在 `workspace/llama.cpp/build_emu` 下构建 `llama.cpp`
- 打开 `GGML_RNPU`
- 指定 `npu-runtime` 和 `npu-kernels` 路径
- 关闭 FPGA 相关选项

编译完成后可执行：

```bash
./8.0.run_emu.sh
./8.1.run_llama.cpp.sh
```

详见 [llama.cpp](./llama-cpp)。

## 清理

需要从干净状态重编时，可执行：

```bash
./clean.sh
```

该脚本会清理顶层 `bin/`，以及 `llama.cpp`、`npu-firmware`、`npu-kernels`、`npu-qemu`、`rvtng-cmodel` 的构建产物。
