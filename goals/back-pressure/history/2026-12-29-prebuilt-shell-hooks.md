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

The two medians add up to 386 ms today and 105 ms with the file, about 0.28 s less for each shell command. An
earlier reading at load 26 gave 273 ms for today's two, so expect less on a quieter machine.

I put the 44,151 Bash commands of the Claude Code sessions active here in the last four days through the same
rules. The file can answer 78% of them. The other 22% save on `hook redact` only, and 3% pay for the attempt as well.

## When it does not save

- The file is built by `hook share`, by each dependency install that shares the hooks and by `hook build`. The timer
  that refreshes the shared checkout runs git alone and does not build. After a merge that changes one of the file's
  sources, both hooks run the full command, about 65 ms slower each than before, until one of the three runs. Eighteen
  commits changed those sources in the 30 days before.
- Only Claude Code's settings start these two hooks, so the other harnesses are unchanged.

The hook appends one line per answer to `beep/hook-quick.ndjson` in the git common dir, with the digest of the
sources that answered. A push, a missing file and a file that fails leave no line. Not measured yet: the saving in
live sessions, which starts once this has landed and the shared checkout has been built from it.
