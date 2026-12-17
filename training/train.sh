#!/bin/sh
set -eu
python -m training.examples
python -u -m mlx_lm.lora --model mlx-community/Qwen2.5-1.5B-Instruct-4bit \
 --train --data training/data --adapter-path training/adapters --mask-prompt \
 --batch-size 2 --num-layers 6 --iters 128 --learning-rate 0.0001 \
 --steps-per-report 8 --steps-per-eval 32 --val-batches 4 --save-every 32 \
 --max-seq-length 320 --seed 48
