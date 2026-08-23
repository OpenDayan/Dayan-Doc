---
sidebar_position: 1
---

# 评估与演示

开发者和用户可通过以下方式评估大衍方案的技术可行性：

- **张量指令集模拟器**：在软件层评估 RVT 指令集与编程模型（详见[微架构与编程模型](../architecture/overview)中的 GEMM 示例）。
- **AI 核 RTL 设计**：基于 Chisel 生成的可综合 SystemVerilog，Verilator + DPI-C 协同仿真（详见 [SoC 设计文档](../architecture/soc)）。
- **FPGA 演示平台**：AXVU13P 板卡，完整的 Host ⇄ FPGA ⇄ DRAM 验证链路（详见 [FPGA 演示平台](./fpga)）。

## 性能与演示

在 FPGA 演示平台上基于 llama.cpp 完成 DeepSeek-R1-Distill-Qwen-1.5B 的端到端推理实测（DUT 主频 50 MHz），详见[实测演示](./demo)。

:::note 待补充
后续将补充：
- 更高主频下的性能数据（吞吐 / 延迟 / 能效）
- 推理效果演示视频
- 与典型硬件的对比
:::
