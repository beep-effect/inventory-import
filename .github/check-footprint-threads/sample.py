"""Compare compiler and lint pool settings using Linux process counts on an isolated Actions runner."""
import hashlib
import json
import os
from pathlib import Path
import resource
import subprocess
import time

root=Path.cwd()
out=Path(os.environ["RUNNER_TEMP"])/"thread-receipts"
out.mkdir()
tools=root/"node_modules/.bin"
pins={"source":subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip(),
      "affinity":sorted(os.sched_getaffinity(0)), "clockTicksPerSecond":os.sysconf("SC_CLK_TCK"),
      "pageBytes":os.sysconf("SC_PAGE_SIZE")}
(out/"host.json").write_text(json.dumps(pins))
files=subprocess.check_output(["git","ls-files","packages/kernel/src/*.ts"],text=True).splitlines()
assert files
cases=["kernel-check","cli-lint","kernel-typed-lint"]
def sample(tool,width,repeat):
    label=f"{tool}-{width}-{repeat}"
    env=os.environ.copy()
    env.pop("RAYON_NUM_THREADS",None)
    if width:
        env["RAYON_NUM_THREADS"]=str(width)
    flags=[f"--threads={width}"] if width else []
    cwd=root
    if tool=="kernel-check":
        cmd=[tools/"tsrs","-p","tsconfig.json"]
        cwd=root/"packages/kernel"
    elif tool=="cli-lint":
        cmd=[tools/"oxlint",*flags,"--quiet","src","test"]
        cwd=root/"packages/tooling/tool/cli"
    else:
        cmd=[tools/"oxlint",*flags,"--config",str(root/".oxlintrc.promises.jsonc"),
             "--disable-nested-config","--format","json",*files]
        env.update(OXLINT_TSGOLINT_PATH=str(tools/"tsrs-lint"),TSRS_FAST="0")
    start=time.monotonic(); peak={}; sums=[]; samples=0
    cpu0=resource.getrusage(resource.RUSAGE_CHILDREN)
    with (out/(label+".log")).open("w") as log:
        child=subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        while child.poll() is None:
            count=0
            for p in Path("/proc").glob("[0-9]*"):
                try:
                    stat=(p/"stat").read_text().rsplit(")",1)[1].split()
                    if int(stat[3])!=child.pid or stat[0]=="Z":
                        continue
                    threads=int(stat[17])
                    count+=threads
                    exe=Path(os.readlink(p/"exe")).name
                    key=exe
                    if exe in {"node","bun"}:
                        args=(p/"cmdline").read_bytes().split(b"\0")
                        key=exe+" "+next((Path(os.fsdecode(a)).name for a in args[1:] if b"oxlint" in a or b"tsrs" in a),"launcher")
                    peak[key]=max(peak.get(key,0),threads)
                except (ValueError,FileNotFoundError,ProcessLookupError,PermissionError):
                    pass
            sums.append(count);samples+=1
            time.sleep(0.025)
    cpu=resource.getrusage(resource.RUSAGE_CHILDREN)
    elapsed=time.monotonic()-start
    result={"case":tool,"width":width or "default","repeat":repeat,"wallSeconds":elapsed,
            "cpuSeconds":cpu.ru_utime+cpu.ru_stime-cpu0.ru_utime-cpu0.ru_stime,
            "sampleCount":samples,"maxThreadsPerProcess":peak,"maxThreadsInSession":max(sums,default=0),
            "exit":child.returncode}
    log=(out/(label+".log")).read_bytes()
    if tool=="kernel-typed-lint":
        report=json.loads(log)
        result["numberOfFiles"]=report["number_of_files"]
        result["diagnostics"]=hashlib.sha256(json.dumps(report["diagnostics"],sort_keys=True).encode()).hexdigest()
    else:
        result["outputSha256"]=hashlib.sha256(log).hexdigest()
    print(json.dumps(result),flush=True)
    return result
all_results=[]
for repeat,widths in enumerate([(0,1,2),(2,0,1),(1,2,0)],1):
    for tool in cases:
        for width in widths:
            all_results.append(sample(tool,width,repeat))
            (out/"results.json").write_text(json.dumps(all_results,indent=2))
for tool in cases:
    runs=[r for r in all_results if r["case"]==tool]
    assert all(r["sampleCount"] and r["maxThreadsInSession"] for r in runs),tool
    assert len({r["exit"] for r in runs})==1,tool
    if tool=="kernel-typed-lint":
        assert all(r["numberOfFiles"]==len(files) for r in runs)
        assert len({r["diagnostics"] for r in runs})==1
