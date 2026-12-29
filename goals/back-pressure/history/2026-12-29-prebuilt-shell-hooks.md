---
type: History
title: The two shell checks start from one prebuilt file
description: What a shell command waits for with the prebuilt file, with an older or missing one, and how often the file can answer.
---

# The two shell checks start from one prebuilt file

`hook bash` and `hook redact` now try one built file first. It can say only that there is nothing to do. Every
other end, a crash included, runs the full command on the same payload, so a refusal or a redaction always comes
from the full command. The shell line itself sends anything that looks like a push or a pull request there.

## What it saves

Measured on DankStation on December 29 in a throwaway clone, load 36 to 38, each launcher line run 30 times by `sh`
with the routes taking turns. Times are milliseconds.

| Route | median | 95th percentile |
| --- | --- | --- |
| `hook bash`, today's line | 193.7 | 233.9 |
| `hook bash`, prebuilt | 51.9 | 59.7 |
| `hook redact`, today's line | 192.2 | 217.4 |
| `hook redact`, prebuilt | 53.2 | 69.6 |
| a push, today's line | 210.6 | 233.3 |
| a push, new line | 205.1 | 249.8 |
| `hook bash`, file older than its sources | 260.1 | 324.2 |
| `hook redact`, file older than its sources | 261.0 | 384.9 |
| `hook bash`, no file | 207.7 | 243.3 |
| `hook redact`, no file | 212.6 | 242.8 |

The two medians add up to 386 ms today and 105 ms with the file, about 0.28 s less for a command whose two hooks the
file both answers. Over all commands, by the shares below, the average is about 0.25 s less. An
earlier reading at load 26 gave 273 ms for today's two, so expect less on a quieter machine.

I put the 44,151 Bash commands of the Claude Code sessions active here in the last four days through the same
rules. The file can answer 78% of them. Another 19% save on `hook redact` only, about 0.14 s, and the last 3%
save there and pay for the attempt, which leaves about 0.07 s.

## When it does not save

- The file is built by `hook share`, by each dependency install that shares the hooks, by `hook build` and by the timed
  refresh. Between a merge that changes one of the file's sources and the next build, both hooks run the full
  command, about 65 ms slower each than before.
- The built file applies the rules of the shared checkout, which follows `main`. A branch that tightens
  `Hook.rules.ts` or `Redact.rules.ts` does not see its own new rule in its own session until it has landed.
- Only Claude Code's settings start these two hooks, so the other harnesses are unchanged.

The hook appends one line per answer to `beep/hook-quick.ndjson` in the git common dir, with the digest of the
sources that answered. A push, a missing file and a file that fails leave no line.

## Live calls

Read from the transcripts of the Claude Code sessions of this repository, with the time each call was asked for,
started and answered. The file was first built at 10:58:29 UTC on December 29. "Before" is the three hours up to
that, "after" the first ten minutes since, at load 32 to 46. The waits include the workstation's own hook, about 40 ms, which
runs beside ours. Times are milliseconds.

| Wait | calls | sessions | median | 95th percentile |
| --- | --- | --- | --- | --- |
| before the command, before | 436 | 13 | 178 | 304 |
| before the command, answered by the file | 10 | 1 | 57 | 61 |
| after the command, before | 1,836 | 27 | 165 | 339 |
| after the command, answered by the file | 40 | 3 | 45 | 63 |

That is about 0.24 s less for a command whose two hooks the file both answers, near the 0.28 s of the throwaway clone.
The sample after is small, because a session uses the file only when its branch holds the new launcher line. All ten
calls answered before the command are from the session that wrote this page.

## How often the file is out of date

I replayed the 218,756 Bash commands these sessions ran in the 30 days before the build against the merges into
`main`. Six merges, with eight commits, changed one of the four sources that existed before the file. This replaces an
earlier count of 24 commits on this page.

| Who builds | commands that would have met an older file |
| --- | --- |
| nobody | 198,378 (91%) |
| the next install or `hook share` any session typed | 350 (0.16%), after the five minutes a refresh may take |
| the timed refresh | those of the half second a build takes; the 141 that ran in the five minutes before the refresh met the old checkout, which the file still matched |

The second row is the best case: it takes every install as one that builds, and an install on a branch without the
builder does not. The replay leaves out a version change of an installed package, which also makes the file older.

So the timed refresh now ends with `hook build --moved`. It builds only when its merge moved the shared checkout and
the file no longer matches its sources. Run by systemd in a throwaway clone, it built nothing with nothing moved and
nothing after a merge that left the sources alone, and it built once after a merge that changed one. With Bun gone from its path the
refresh still succeeded. A run with nothing to do takes 239 ms and 0.36 s of processor time (median of 20, load
about 45), once every five minutes.

The step is a file of its own beside the installed service, so no installed service has to change. A clone gets it at
its next dependency install or `hook share` from a branch that holds this. A build that fails is not tried again until the checkout moves again
or something is installed.
