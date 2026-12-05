#!/usr/bin/env python3
"""Capture the Turbo graph the real runner requested without executing its tasks."""
import json
import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

args = sys.argv[1:]
assert args[0] == "run", args
split = args.index("--") if "--" in args else len(args)
before = [a for a in args[:split] if a != "--summarize" and not a.startswith("--log-file=")]
raw = subprocess.check_output([os.environ["ACTUAL_TURBO"], *before, "--dry=json", *args[split:]])
tasks = json.loads(raw)["tasks"]
compact = []
for t in tasks:
    compact.append({
        "id": t["taskId"],
        "hash": t["hash"],
        "cache": t["resolvedTaskDefinition"]["cache"],
        "command": t["command"],
    })
out = Path(os.environ["HASH_RESULTS"]) / (str(uuid4()) + ".json")
out.write_text(json.dumps({"step": os.environ["PUSH_STEP"], "args": args, "tasks": compact}))
print(f"Recorded {len(tasks)} task hashes for {os.environ['PUSH_STEP']}")
