"""Observe a real check and a hooked push on an otherwise isolated runner."""
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import time

proof = Path(os.environ["RUNNER_TEMP"]) / "guard-receipts"
proof.mkdir()
zero = time.monotonic()

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def processes():
    result = {}
    for entry in Path("/proc").iterdir():
        if not entry.name.isdigit():
            continue
        try:
            fields = (entry / "stat").read_text().rsplit(")", 1)[1].split()
            if fields[0] == "Z":
                continue
            args = [a.decode(errors="replace") for a in (entry / "cmdline").read_bytes().split(b"\0") if a]
            result[int(entry.name)] = {
                "ppid": int(fields[1]), "pgid": int(fields[2]), "sid": int(fields[3]),
                "start": int(fields[19]), "cpuTicks": int(fields[11])+int(fields[12]),
                "rssPages": int(fields[21]), "args": args,
            }
        except (FileNotFoundError, ProcessLookupError, PermissionError):
            continue
    return result

def descendants(table, root):
    found = {root}
    while True:
        children = {pid for pid, p in table.items() if p["ppid"] in found}
        if children <= found:
            return found
        found.update(children)

def identity(pid,p):
    return pid,p["start"]

def kind(p):
    args = p["args"]
    if not args:
        return ""
    if any("/Guard/bin.main.ts" in a for a in args):
        return "guard"
    if any(Path(a).name in {"turbo", "turbo.exe", "vitest", "workerd", "vitest.mjs"} for a in args[:3]):
        return "tool"
    return ""

def save(name, data):
    (proof / name).write_text(json.dumps(data, indent=2) + "\n")

def own_signal(pid, expected, sig):
    # Pin the target across process-table reads and delivery of the signal.
    fd = os.pidfd_open(pid)
    try:
        assert processes()[pid]["start"] == expected
        signal.pidfd_send_signal(fd, sig)
    finally:
        os.close(fd)

lease_regex = re.compile(r"LEASE ([0-9a-z-]+) in ([^\r\n ]+) \(")
def watch_for_run(label, cmd, is_push):
    before = {identity(pid,p) for pid,p in processes().items() if kind(p)}
    log = proof / (label+".log")
    with log.open("w") as stream:
        proc = subprocess.Popen(cmd, stdout=stream, stderr=subprocess.STDOUT, start_new_session=True)
    tracked = set()
    deadline = time.monotonic() + 900
    while time.monotonic() < deadline:
        table = processes()
        family = descendants(table, proc.pid)
        tracked.update(identity(pid,table[pid]) for pid in family if pid in table)
        tools = [pid for pid in family if pid in table and kind(table[pid])=="tool"]
        leases = lease_regex.findall(log.read_text(errors="replace")) if is_push else []
        if tools and (not is_push or leases):
            break
        assert proc.poll() is None, (label, proc.returncode, log.read_text(errors="replace")[-1500:])
        time.sleep(0.25)
    else:
        raise RuntimeError(label + " never reached a live task")
    lease = None
    if is_push:
        lease_name, path = leases[-1]
        lease = Path(path)
        owner = int(lease_name.split("-")[2])
        assert owner in family and lease.is_dir()
        assert git("show-ref","--verify","refs/beep/pre-push/"+lease_name)
    else:
        owner = proc.pid
    save(label+"-before-kill.json", {"owner":owner,"clockTicks":os.sysconf("SC_CLK_TCK"),
         "pageSize":os.sysconf("SC_PAGE_SIZE"), "observed":{p:table[p] for p in family if p in table}})
    own_signal(owner,table[owner]["start"],signal.SIGKILL)
    sent = time.monotonic()
    while time.monotonic()-sent < 60:
        table = processes()
        survivors = [pid for pid,p in table.items() if identity(pid,p) in tracked]
        for pid in survivors:
            tracked.update(identity(n,table[n]) for n in descendants(table,pid) if n in table)
        time.sleep(0.5)
    table = processes()
    live = {pid:p for pid,p in table.items() if identity(pid,p) in tracked or (kind(p) and identity(pid,p) not in before)}
    save(label+"-after-kill.json", {"elapsedSeconds":time.monotonic()-sent,"live":live})
    assert not live, (label, list(live))
    assert proc.wait(timeout=8) != 0
    return lease

save("source.json", {"revision":git("rev-parse","HEAD"),"base":git("rev-parse","HEAD^1")})
watch_for_run("check", ["bun","run","check"], False)
remote = Path(os.environ["RUNNER_TEMP"]) / "guard-remote.git"
git("init","--bare","--initial-branch=main",str(remote))
(remote / "objects/info/alternates").write_text(git("rev-parse","--path-format=absolute","--git-path","objects")+"\n")
git("-C",str(remote),"update-ref","refs/heads/main",git("rev-parse","HEAD^1"))
push = ["git","push",str(remote),"HEAD:refs/heads/guard-probe"]
old = watch_for_run("push", push, True)
ref = "refs/beep/pre-push/"+old.name
assert old.exists() and git("show-ref","--verify",ref)
save("before-next-push.json", {"lease":str(old),"folders":sorted(p.name for p in old.iterdir()),"ref":ref})
log = proof / "next-push.log"
with log.open("w") as stream:
    proc = subprocess.Popen(push,stdout=stream,stderr=subprocess.STDOUT,start_new_session=True)
for _ in range(240):
    content = log.read_text(errors="replace")
    new = lease_regex.findall(content)
    if new:
        break
    assert proc.poll() is None, proc.returncode
    time.sleep(0.25)
else:
    raise RuntimeError("next hooked push did not acquire a lease")
assert re.search(r"CLEANED [1-9].*leftovers of pushes whose process is gone",content)
assert not old.exists() and not git("for-each-ref","--format=%(refname)",ref)
assert new[-1][0] != old.name
owner = int(new[-1][0].split("-")[2])
table = processes()
assert owner in descendants(table,proc.pid)
own_signal(owner,table[owner]["start"],signal.SIGINT)
assert proc.wait(timeout=90) != 0
assert not Path(new[-1][1]).exists() and not git("for-each-ref","--format=%(refname)","refs/beep/pre-push/")
save("next-push-cleanup.json", {"oldLease":str(old),"oldFolderPresent":old.exists(),"oldRef":git("for-each-ref","--format=%(refname)",ref),
     "sweep":[line for line in content.splitlines() if "CLEANED" in line],"elapsedSeconds":time.monotonic()-zero})
