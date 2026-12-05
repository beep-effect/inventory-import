"""Observe both sides of the actual runner memory gate on one hosted VM."""
import json
import os
import subprocess
import time
from pathlib import Path

out = Path(os.environ["RUNNER_TEMP"]) / "memory-floor"
out.mkdir()
command = ["bun", "run", "beep", "check", "run", "--", "turbo", "run",
           "@inventory/patches#patches:installed", "--summarize"]
events = []
gib = 1 << 30


def available():
    for line in Path("/proc/meminfo").read_text().splitlines():
        if line.startswith("MemAvailable:"):
            return int(line.split()[1]) * 1024
    raise RuntimeError("MemAvailable missing")


def record(event):
    events.append({"event": event, "monotonic": time.monotonic(), "available": available()})
    (out / "memory.json").write_text(json.dumps(events, indent=2))


initial = available()
assert initial >= 4 * gib
size = min(initial // 8, gib)
floor = (initial - size // 2) / gib
env = dict(os.environ, BEEP_MEMORY_FLOOR_GIB=f"{floor:.3f}", BEEP_CHECK_LABEL="hosted-floor")
(out / "setup.json").write_text(json.dumps({"commit": subprocess.check_output(
    ["git", "rev-parse", "HEAD"], text=True).strip(), "floorGiB": floor, "allocation": size}))
record("before allocation")
ballast = bytearray(b"X") * size
record("resident allocation")
assert available() < floor * gib

log = out / "wait.log"
with log.open("w") as stream, subprocess.Popen(command, stdout=stream, stderr=subprocess.STDOUT, env=env) as child:
    deadline = time.monotonic() + 30
    while "Waiting for memory:" not in log.read_text():
        assert child.poll() is None and time.monotonic() < deadline
        time.sleep(0.1)
    record("runner waiting")
    del ballast
    record("allocation released")
    assert child.wait(timeout=75) == 0
waiting = log.read_text()
assert waiting.count("Waiting for memory:") == 1 and "Memory returned after" in waiting
record("waiting run complete")
above = out / "above.log"
with above.open("w") as stream:
    subprocess.run(command, stdout=stream, stderr=subprocess.STDOUT, env=env, check=True, timeout=60)
assert "Memory: started at once" in above.read_text() and "Waiting for memory:" not in above.read_text()
record("above-floor run complete")
