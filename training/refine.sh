#!/bin/sh
set -eu
python -m training.refine
mkdir -p training/first
cp training/adapters/adapters.safetensors training/first/adapters.safetensors
python -u -m mlx_lm lora --model mlx-community/Qwen2.5-1.5B-Instruct-4bit \
 --resume-adapter-file training/first/adapters.safetensors \
 --train --data training/refinement --adapter-path training/adapters --mask-prompt \
 --batch-size 2 --num-layers 6 --iters 72 --learning-rate 0.00006 \
 --steps-per-report 8 --steps-per-eval 36 --val-batches 3 --save-every 36 \
 --max-seq-length 320 --seed 39
