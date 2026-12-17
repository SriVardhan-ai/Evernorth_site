"""One serialized local inference worker. All inference stays on this computer."""

import os
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from importlib.util import find_spec
from pathlib import Path

import httpx

from .prompts import BASE, ROUTER

ROOT = Path(__file__).resolve().parents[1]
POOL = ThreadPoolExecutor(max_workers=1)


@lru_cache(maxsize=1)
def load_adapter():
    from mlx_lm import load

    return load(
        os.environ.get("PORTAL_MODEL_PATH", BASE),
        adapter_path=str(ROOT / "training/adapters"),
        trust_remote_code=False,
    )


@lru_cache(maxsize=2)
def weights(stage):
    import mlx.core as mx

    return list(
        mx.load(str(ROOT / "training" / stage / "adapters.safetensors")).items()
    )


def local(messages, limit):
    from mlx_lm import generate

    model, tokenizer = load_adapter()
    # The single-worker executor serializes adapter changes and generation.
    stage = (
        "first"
        if messages[0]["content"] == ROUTER
        and (ROOT / "training/first/adapters.safetensors").exists()
        else "adapters"
    )
    model.load_weights(weights(stage), strict=False)
    prompt = tokenizer.apply_chat_template(
        messages, tokenize=False, add_generation_prompt=True
    )
    text = generate(model, tokenizer, prompt=prompt, max_tokens=limit, verbose=False)
    return text.strip(), len(tokenizer.encode(text))


def complete(messages, limit, model=None):
    if (
        model is None
        and find_spec("mlx_lm") is not None
        and (ROOT / "training/adapters/adapters.safetensors").is_file()
    ):
        return POOL.submit(local, messages, limit).result(timeout=45)
    response = httpx.post(
        "http://127.0.0.1:11434/api/chat",
        json={
            "model": model or os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b-instruct"),
            "messages": messages,
            "stream": False,
            "options": {"temperature": 0, "num_predict": limit},
        },
        timeout=25,
        trust_env=False,
    )
    response.raise_for_status()
    data = response.json()
    return data["message"]["content"].strip(), data.get("eval_count", 0)
