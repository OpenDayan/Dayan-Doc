---
sidebar_position: 6
---

# llama.cpp

`workspace/llama.cpp` 是 Dayan 软件栈中的上层推理示例仓库，用于验证 NPU runtime、kernel 包和推理框架之间的集成关系。

## 主要作用

这个子仓在当前工作空间中作为一个已经接入 Dayan 后端的应用示例，用来验证：

- 上层应用能否调用 NPU 后端
- runtime 与 kernel 包能否协同工作
- 仿真环境下的大模型推理链路是否可跑通

## 构建方式

顶层脚本 `7.compile_llama.cpp.sh` 会在 `workspace/llama.cpp` 下创建 `build_emu/` 目录，并使用 CMake 进行构建。

该脚本会显式设置以下选项：

| 选项 | 作用 |
| --- | --- |
| `-DGGML_RNPU=ON` | 打开 Dayan NPU 后端 |
| `-DRNPU_RT_PATH=...` | 指定 `Dayan-Runtime` 路径 |
| `-DRNPU_KERNEL_PATH=...` | 指定 `Dayan-ops` 路径 |
| `-DUSE_FPGA=OFF` | 使用仿真环境而非 FPGA |
| `-DGGML_OPENMP=OFF` | 关闭 OpenMP |
| `-DGGML_NATIVE=OFF` | 关闭本机指令优化 |

编译完成后，`llama-cli` 会被拷贝到顶层 `bin/llama-cli`。

## 目录说明

`llama.cpp` 仓库本身目录很多，但在当前集成场景下，使用者通常只需要关心以下位置：

| 路径 | 说明 |
| --- | --- |
| `CMakeLists.txt` | 顶层构建入口 |
| `build_emu/` | 顶层脚本创建的仿真构建目录 |
| `tools/`、`examples/` | llama.cpp 自带工具与示例 |

如果只是按照 `Dayan-Setup` 的既定流程运行，不需要直接进入这些目录做额外操作。

## 获取并转换示例模型

当前示例使用 [DeepSeek-R1-Distill-Qwen-1.5B](https://huggingface.co/deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B)。下载得到的是 Hugging Face 的 SafeTensors 权重；使用前需先转为 GGUF，再执行项目所用的量化步骤。

假定 `llama.cpp` 与下载得到的 `DeepSeek-R1-Distill-Qwen-1.5B` 目录位于同一父目录：

```text
parent-directory/
├── llama.cpp/
└── DeepSeek-R1-Distill-Qwen-1.5B/
```

进入 `llama.cpp` 目录后，先安装转换依赖，并将 SafeTensors 模型转换为 F16 GGUF：

```bash
cd llama.cpp
pip install -r requirements.txt

python convert_hf_to_gguf.py ../DeepSeek-R1-Distill-Qwen-1.5B
```

该命令会在模型目录下生成 `DeepSeek-R1-Distill-Qwen-1.5B-F16.gguf`。随后仍在 `llama.cpp` 目录执行：

```bash
./build/bin/llama-quantize \
  ../DeepSeek-R1-Distill-Qwen-1.5B/DeepSeek-R1-Distill-Qwen-1.5B-F16.gguf \
  ../DeepSeek-R1-Distill-Qwen-1.5B/DeepSeek-R1-Distill-Qwen-1.5B-BF16.gguf \
  BF16
```

## 运行流程

```bash
./7.compile_llama.cpp.sh
./8.0.run_emu.sh
./8.1.run_llama.cpp.sh
```

这三步分别对应：

1. 构建带 NPU 后端的 `llama.cpp`
2. 启动仿真环境
3. 调用 `llama-cli` 推理

调用 `llama-cli` 推理前，需要先完成上一节的模型下载、GGUF 转换与量化，并修改该脚本中的模型路径。

## 当前示例命令

`8.1.run_llama.cpp.sh` 当前会执行：

- `bin/llama-cli`
- 指定一个 GGUF 模型文件
- 使用 `-ngl 29`
- 设置 `-ctk bf16` 和 `-ctv bf16`
- 传入简单提示词 `"你好"`

## 与其他子仓的关系

`llama.cpp` 依赖以下组件：

| 组件 | 作用 |
| --- | --- |
| `Dayan-Runtime` | 提供运行时接口 |
| `Dayan-ops` | 提供 kernel 相关产物 |
| `Dayan-EMU` | 提供张量指令仿真 |
| `QEMU` | 提供整机模拟环境 |
| `Dayan-Firmware` | 提供启动固件 |
