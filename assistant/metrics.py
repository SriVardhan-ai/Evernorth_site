from collections import Counter, deque
from statistics import median
from threading import Lock

lock = Lock()
counts = Counter()
latency = deque(maxlen=500)


def record(event, seconds=None):
    with lock:
        counts[event] += 1
        if seconds is not None:
            latency.append(seconds)


def snapshot():
    with lock:
        return dict(
            counts=dict(counts), median_seconds=median(latency) if latency else None
        )
