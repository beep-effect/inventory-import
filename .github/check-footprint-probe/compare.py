"""Measure the real pre-push Turbo invocations on two controlled prospective trees."""
import collections
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from subprocess import check_call as run
def git(*args):
    return subprocess.check_output(["git", "-c", "core.hooksPath=/dev/null", *args], text=True).strip()

root = Path.cwd()
proof = Path(os.environ["RUNNER_TEMP"]) / "hash-receipts"
proof.mkdir()
original = git("rev-parse", "HEAD")
package = "packages/kernel/src/AccessError.errors.ts"
cli = "packages/tooling/tool/cli"
remote = proof / "local-origin.git"
git("init", "--bare", "--initial-branch=main", str(remote))
objects = git("rev-parse", "--path-format=absolute", "--git-path", "objects")
(remote / "objects/info/alternates").write_text(objects + "\n")
git("push", str(remote), original + ":refs/heads/main")
git("switch", "-c", "push-a", original)
def append(path, line):
    with Path(path).open("a") as out:
        out.write("\n" + line + "\n")

append(package, "// Local cache comparison, case A.")
git("commit", "-am", "Change one kernel source on the first main")
a = git("rev-parse", "HEAD")
git("push", str(remote), "HEAD:refs/heads/push-a")
git("switch", "-c", "cli-only", original)
manifest = Path(cli + "/package.json")
body = manifest.read_text()
assert '"name": "@beep/repo-cli"' in body
manifest.write_text(body.replace('"name": "@beep/repo-cli"', '"name": "@beep/repo-cli",\n  "x-cache-comparison": true', 1))
append(cli + "/turbo.json", "// Local comparison of a CLI-only merge.")
append(cli + "/src/commands/Laws/Collections.check.ts", "// Local comparison of a CLI-only merge.")
git("commit", "-am", "Change only the CLI manifest, Turbo definition and law source")
git("switch", "-c", "second-main", original)
git("merge", "--no-ff", "--no-edit", "cli-only")
main_b = git("rev-parse", "HEAD")
git("push", str(remote), "HEAD:refs/heads/main")
git("switch", "-c", "push-b")
append(package, "// Local cache comparison, case B.")
git("commit", "-am", "Change the same kernel source on the second main")
b = git("rev-parse", "HEAD")
git("push", str(remote), "HEAD:refs/heads/push-b")
assert git("diff", "--name-only", original, a) == git("diff", "--name-only", main_b, b) == package
cli_paths = git("diff", "--name-only", original, main_b).splitlines()
assert len(cli_paths) == 3 and all(p.startswith(cli + "/") for p in cli_paths)
(proof / "refs.txt").write_text(git("ls-remote", str(remote)) + "\n" + "\n".join(cli_paths) + "\n")
plan_program = """
import * as Effect from 'effect/Effect';
import * as Services from '@effect/platform-bun/BunServices';
import { prePushPlan } from './packages/tooling/tool/cli/src/commands/Ci/PrePushPlan.task.ts';
const steps = await Effect.runPromise(prePushPlan({cwd:process.cwd(), base:process.env.PUSH_BASE}).pipe(Effect.provide(Services.layer)));
await Bun.write(process.env.PLAN_FILE, JSON.stringify(steps));
"""
graphs = []
for label, base, head in [("A", original, a), ("B", main_b, b)]:
    git("checkout", "--detach", head)
    git("update-ref", "refs/remotes/origin/main", base)
    results = proof / label
    results.mkdir()
    plan = proof / (label + "-plan.json")
    run(["bun", "-e", plan_program], env=dict(os.environ, PUSH_BASE=base, PLAN_FILE=str(plan)))
    shim = root / "node_modules/.bin/turbo"
    actual = root / "node_modules/turbo/bin/turbo"
    if label == "A":
        assert shim.is_symlink() and shim.resolve() == actual.resolve()
        shim.unlink()
        shutil.copy2(Path(__file__).with_name("hash-wrapper.py"), shim)
        shim.chmod(0o755)
    for step in json.loads(plan.read_text()):
        args = step["args"]
        if args[:4] != ["run", "--silent", "beep", "check"]:
            print("Non-Turbo step:", step["name"], args, flush=True)
            continue
        assert args[4] in {"laws", "packages", "run"}, step
        prior = len(list(results.glob("*.json")))
        env = dict(os.environ, **step.get("env", {}))
        ceilings = step.get("ceilings", {})
        if "turbo" in ceilings:
            env["BEEP_TURBO_CEILING"] = str(ceilings["turbo"])
        vitest = ceilings.get("vitest")
        if isinstance(vitest, dict) and "value" in vitest:
            env["BEEP_VITEST_CEILING"] = str(vitest["value"])
        env.update(HASH_RESULTS=str(results), ACTUAL_TURBO=str(actual), PUSH_STEP=step["name"])
        run(["bun", *args], env=env)
        assert len(list(results.glob("*.json"))) > prior, step["name"]
    graph = collections.defaultdict(set)
    for file in results.glob("*.json"):
        for task in json.loads(file.read_text())["tasks"]:
            if task["cache"] and task["command"] != "<NONEXISTENT>":
                assert task["hash"], task
                graph[task["id"]].add(task["hash"])
    assert graph and any("doc" in task for task in graph) and any(task.endswith("#check") for task in graph)
    graphs.append(graph)
left, right = graphs
tasks = sorted(left.keys() | right.keys())
stable = [task for task in tasks if left.get(task) == right.get(task)]
report = {"source": original, "mainA": original, "pushA": a, "mainB": main_b, "pushB": b,
          "inA": len(left), "inB": len(right), "union": len(tasks), "unchanged": len(stable),
          "unchangedIds": stable, "changedIds": sorted(set(tasks) - set(stable))}
(proof / "comparison.json").write_text(json.dumps(report, indent=2))
print(f"{original}: {len(stable)}/{len(tasks)} executable cacheable task IDs retain every hash")
if sys.argv[1] == "landed" and len(stable) * 2 < len(tasks):
    sys.exit("Fewer than half retain all hashes")
