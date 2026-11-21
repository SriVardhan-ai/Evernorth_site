"""Runs federated training in the background: a cycle now, then one every FL_INTERVAL_MINUTES (default 60).

    python -m federated.worker                 # keep running
    python -m federated.worker --once          # one cycle, then exit (good for cron / scheduled jobs)
"""
from __future__ import annotations

import argparse
import os
import signal
import time
from datetime import datetime

from common.rest import Rest
from .run import run_cycle

stop = False


def _bye(*_):
    global stop
    stop = True
    print("stopping after the current wait…")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--rounds", type=int, default=int(os.environ.get("FL_ROUNDS", 10)))
    ap.add_argument("--interval", type=float, default=float(os.environ.get("FL_INTERVAL_MINUTES", 60)))
    ap.add_argument("--dp-sigma", type=float, default=float(os.environ.get("FL_DP_SIGMA", 0)))
    a = ap.parse_args()
    signal.signal(signal.SIGINT, _bye); signal.signal(signal.SIGTERM, _bye)
    rest = Rest()
    first = not rest.select("fl_models", "version", limit=1)
    while not stop:
        print(f"[{datetime.now():%Y-%m-%d %H:%M:%S}] federated cycle starting")
        try:
            run_cycle(rest, rounds=max(a.rounds, 20) if first else a.rounds, dp_sigma=a.dp_sigma, benchmark=first)
            first = False
        except Exception as e:                       # keep the worker alive; try again next interval
            print("cycle failed:", e)
        if a.once:
            break
        for _ in range(int(a.interval * 60)):
            if stop:
                break
            time.sleep(1)


if __name__ == "__main__":
    main()
