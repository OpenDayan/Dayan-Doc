---
sidebar_position: 5
---

# Runtime 与 Firmware

`Dayan-Runtime` 和 `Dayan-Firmware` 分别对应运行时软件层和启动固件层。前者负责向上提供可调用接口，后者负责提供整机启动所需的 bootrom。

## Dayan-Runtime

`Dayan-Runtime` 主要由三部分组成：

| 部分 | 作用 |
| --- | --- |
| NPU-Driver | 调用底层 XDMA 驱动，抽象出 NPU 设备初始化、MMIO 读写、memcpy（DMA）读写功能 |
| NPU-Runtime | NPU 运行时库，使用 NPU-Driver 层的抽象，提供 `contextInit`、`kernelLaunch`、`memcpy` 等基础功能支持 |
| NPU-Linker | 工具流脚本，读入 riscv64 ELF，转换为 kernelDesc 描述并生成对应 `.c` 文件 |

### 顶层目录

| 路径 | 说明 |
| --- | --- |
| `include/` | 头文件和对外接口声明 |
| `src/` | Driver 与 Runtime 实现 |
| `test/` | 运行时和驱动测试程序 |
| `scripts/` | 测试启动脚本 |

这个子仓主要服务于上层软件集成，特别是 `llama.cpp` 的 NPU 后端接入；其 driver 层还提供 `npu_device_init/deinit`、`npu_mmio_read/write`、`npu_memcpy_to_dev`、`npu_memcpy_from_dev`、`npu_start`、`npu_check`、`npu_abort` 等同步接口。NPU-Linker 的用法是 `python NPULinker.py YOUR_ELF_FILE`，用于把设备端 ELF 转成 runtime 可加载的 kernel 描述和 C 数据文件。

## Dayan-Firmware

`Dayan-Firmware` 用于生成 NPU 启动固件。当前工作空间中有两套固件目录：

| 目录 | 作用 |
| --- | --- |
| `bl0/` | 带 runtime 的 bootrom |
| `bl0-noruntime/` | 不带 runtime 的 bootrom |

顶层脚本 `5.compile_firmware.sh` 会分别进入这两个目录执行 `make`，并将产物拷贝到顶层 `bin/`。

### 构建产物

在 `Dayan-Setup` 顶层，主要产物是以下两个文件：

| 顶层产物 | 来源 | 用途 |
| --- | --- | --- |
| `bin/bootrom.elf` | `bl0/bootrom.elf` | 带 runtime 模式启动 |
| `bin/bootrom-noruntime.elf` | `bl0-noruntime/bootrom.elf` | 裸机调试模式启动 |

## 使用场景

### 何时使用 runtime

如果目标是：

- 验证上层应用调用链路
- 运行 `llama.cpp`
- 观察 runtime 参与后的执行流程

应使用带 runtime 的启动链路，也就是 `bootrom.elf`。

### 何时使用 no-runtime

如果目标是：

- 裸机算子测试
- 单步调试某个 kernel
- 简化启动路径

应优先使用 `bootrom-noruntime.elf`。
