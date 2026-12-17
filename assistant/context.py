"""Ephemeral, member-bound topic pointers. No tokens, prompts or record values."""

import secrets
import time
from collections import OrderedDict
from threading import Lock

_cache = OrderedDict()
_lock = Lock()
TTL = 900


def remember(uid, scope):
    key = secrets.token_urlsafe(24)
    with _lock:
        now = time.monotonic()
        while _cache and (len(_cache) >= 512 or next(iter(_cache.values()))[0] <= now):
            _cache.popitem(last=False)
        _cache[key] = (now + TTL, uid, scope)
    return key


def recall(uid, key):
    with _lock:
        entry = _cache.get(key)
        if entry and entry[1] == uid and entry[0] > time.monotonic():
            return entry[2]
