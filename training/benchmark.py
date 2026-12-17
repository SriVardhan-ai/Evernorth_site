import json, psutil
from dotenv import load_dotenv

load_dotenv(".env")
from verify.slm import checks as s

peak = [0]


def monitor(stop, _):
    while not stop.is_set():
        peak[0] = max(peak[0], psutil.Process().memory_info().rss)
        stop.wait(0.1)


s.monitor = monitor
out = s.evaluate(None)
out["M8"] = [peak[0] / 1e9, "Python process RSS GB, excludes GPU allocations"]
print(json.dumps(out, indent=2))
