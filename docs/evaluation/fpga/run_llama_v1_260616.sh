#!/bin/bash
set -e

PROMPT="你好"
SEED=1
./llama-cli-v1 -m ./models/DeepSeek-R1-Distill-Qwen-1.5B-BF16.gguf -s "$SEED" -p "$PROMPT" -ngl 29 -ctk bf16 -ctv bf16 -fa off --no-warmup

