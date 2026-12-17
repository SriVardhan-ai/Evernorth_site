# Local Qwen adaptation

Run from the repository root on an Apple Silicon Mac with an activated Python 3.12 environment. The base checkpoint is mlx-community/Qwen2.5-1.5B-Instruct-4bit.

```sh
python -m pip install -e '.[local_slm]'
python -m training.evaluate
python -m unittest tests.test_server tests.test_conversation
(cd frontend && node check-followup.mjs && npm run build)
uvicorn server:app --host 127.0.0.1 --port 8000
```

The training script creates a deterministic split of synthetic messages. Only assistant completions contribute to the loss. LoRA updates six transformer layers. The portal-adapter router identifies ambiguous requests. If it asks for clarification during a conversation, training/first checks for a follow-up or refusal. The refined adapter in training/adapters writes the explanation. The local worker swaps the sets of weights on a single base model. All trained adapters are included in this checkout. To retrain from scratch, run `sh training/train.sh` followed by `sh training/refine.sh` and `sh training/portal.sh`. These commands overwrite the adapter files. Restart the API after retraining to reload weights. The public checkpoint downloads once. Set PORTAL_MODEL_PATH to a local copy to run offline.

For ambiguous questions the assistant predicts a record category or a follow-up, then writes an explanation from current facts. The server maps categories to fixed read-only queries using the current access token. It caches up to 512 member-bound pointers to a topic and optional record identifiers for 15 minutes. Each follow-up fetches records again. No model trains on member chats. Clearing the chat discards the browser pointer. The local adapter takes priority over Ollama for regular chat. When the adapter or MLX is absent, the app uses the configured Ollama model with the same prompts. Explicit Ollama comparisons in verify.runner evaluate the original base models separately.

The synthetic evaluation checks intent labels and prints four two-turn conversations for review. The number check can reject a new number but cannot prove that an existing number was attributed to the correct record. Always review the displayed sources. Synthetic demonstration only.
