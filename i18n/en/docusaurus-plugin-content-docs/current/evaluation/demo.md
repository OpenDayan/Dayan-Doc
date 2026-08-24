---
sidebar_position: 3
---

import TerminalPlayer from '@site/src/components/TerminalPlayer';

# 实测演示：FPGA 上运行 llama.cpp

我们在 [FPGA 演示平台](./fpga)（AXVU13P）上完成了端到端的大模型推理验证：基于开源 llama.cpp 推理框架，将 GGUF 模型直接部署到大衍 AI 核上运行。

## 测试配置

| 项目 | 配置 |
| --- | --- |
| 板卡 | AXVU13P（`xcvu13p-fhgb2104-2-i`） |
| DUT 配置 | `rvtsoc`（`RvtsocWrapper`，`RvtsocConfig`） |
| DUT 算力 | FP8 **4 TFLOPS/GHz** , BF16 **2 TFLOPS/GHz**<br/>200 / 100 GFLOPS @ 50 MHz |
| DUT 主频 | **50 MHz**（`clk_wiz_0` 默认输出） |
| 内存 | 板载 DDR4 16 GB（主机 DMA 与 DUT 共享） |
| 推理框架 | llama.cpp（RNPU backend） |
| 模型 | DeepSeek-R1-Distill-Qwen-1.5B（BF16，GGUF） |

## 运行效果

通过 `llama-cli` 与模型交互，模型可正常完成思考（thinking）与回答。启动脚本（`fpga/run_llama_v1_260616.sh`）：

```bash
./llama-cli-v1 -m ./models/DeepSeek-R1-Distill-Qwen-1.5B-BF16.gguf \
  -s 1 -p "你好" -ngl 29 -ctk bf16 -ctv bf16 -fa off --no-warmup
```

其中 `-ngl 29` 将全部 29 层 offload 到 FPGA，`-ctk/-ctv bf16` 使用 BF16 的 KV cache。

<TerminalPlayer src={require('./fpga/dayan-llama-demo.cast')} />

## 性能数据

| 指标 | 数值 |
| --- | --- |
| Prompt 处理速度 | 2.5 t/s |
| 生成速度 | 0.6 t/s |

## 内存占用

llama.cpp 内存统计（MiB）：

| 设备 | 总占用 | 空闲 | 模型 | 上下文 | 计算 | 其他 |
| --- | --- | --- | --- | --- | --- | --- |
| RNPU-0 | 4095 | 702 | 2944 | 112 | 320 | 16 |
| Host | 509 | — | 445 | 0 | 64 | — |

模型权重（约 2.9 GiB）完整驻留在 FPGA 侧 DDR4 中，主机仅保留少量元数据与计算缓冲，验证了 Host ⇄ FPGA ⇄ DRAM 完整链路下的权重常驻推理方案。

## 说明

- 当前主频为 50 MHz，为平台默认配置；`RvtsocConfig` 的算力指标（FP8 4 TFLOPS/GHz / BF16 2 TFLOPS/GHz）为按主频归一化的峰值算力，当前主频远低于此，可通过 `tcl/set_clk.tcl` 提升时钟频率以获得更高吞吐。
- 本次测试为功能与链路验证，后续将补充更高主频下的吞吐 / 延迟数据及与典型硬件的对比。
