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
# Turbo defers hashes whose inputs include outputs of upstream tasks. Run the
# requested graph when necessary and take the final hashes from its own summary.
deferred = {t["taskId"] for t in tasks if not t["hash"] and
            t["command"] != "<NONEXISTENT>" and t["resolvedTaskDefinition"]["cache"]}
runtime_hashes = {}
summary_file = None
if deferred:
    summaries = Path(".turbo/runs")
    existing = set(summaries.glob("*.json"))
    completed = subprocess.run([os.environ["ACTUAL_TURBO"], *before, "--summarize", *args[split:]])
    new_files = set(summaries.glob("*.json")) - existing
    summary_file, = [f for f in new_files if "tasks" in json.loads(f.read_text())]
    summary = json.loads(summary_file.read_text())
    runtime_hashes = {t["taskId"]: t["hash"] for t in summary["tasks"] if t.get("hash")}
    evidence = Path(os.environ["HASH_RESULTS"]).parent / (Path(os.environ["HASH_RESULTS"]).name + "-runtime.json")
    evidence.write_text(json.dumps({"exit": completed.returncode, "summary": summary}))
    assert deferred <= runtime_hashes.keys(), sorted(deferred - runtime_hashes.keys())

compact = []
for t in tasks:
    compact.append({
        "id": t["taskId"],
        "hash": t["hash"] or runtime_hashes.get(t["taskId"]),
        "cache": t["resolvedTaskDefinition"]["cache"],
        "command": t["command"],
    })
out = Path(os.environ["HASH_RESULTS"]) / (str(uuid4()) + ".json")
out.write_text(json.dumps({"step": os.environ["PUSH_STEP"], "args": args, "tasks": compact}))
print(f"Recorded {len(tasks)} task hashes for {os.environ['PUSH_STEP']}")
