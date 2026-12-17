#!/bin/sh
set -eu
python -m training.portal
python -u -m mlx_lm lora --model mlx-community/Qwen2.5-1.5B-Instruct-4bit \
 --resume-adapter-file training/first/adapters.safetensors \
 --train --data training/portal-data --adapter-path training/portal-adapter --mask-prompt \
 --batch-size 2 --num-layers 6 --iters 70 --learning-rate 0.00005 \
 --steps-per-report 10 --steps-per-eval 35 --val-batches 5 --save-every 35 \
 --max-seq-length 384 --seed 710
