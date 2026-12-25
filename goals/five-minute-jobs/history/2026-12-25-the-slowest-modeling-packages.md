---
type: History
title: The slowest modeling packages
description: Why the job of the six slowest modeling packages still passed five minutes once lightened, and the widths that fill its runner
---

"Check, test and build (the slowest modeling packages)" took 300, 248, 297, 256 and 321 seconds in the last five full
merge groups. The last one, #2376's own (run 51725006771), ran without `@beep/annotation` and was still the slowest.

| In that run | Seconds |
| --- | --- |
| From the first task to the last | 279 |
| Processor time | 698, which four cores could do in 175 |
| `@beep/yaml`'s tests, begun last | 130, of which 117 with no other task beside them |

- Three test runs went at once with one worker each. Turbo gives no order among tasks that wait for nothing, and in the
  three merge groups read, `@beep/yaml`'s tests began last or next to last. One worker then kept the runner while three
  cores were idle.
- The tests divide well. The longest of `@beep/yaml`'s 183 test files takes 12 of their 70 seconds, and the longest of
  `@beep/markdown`'s 140 takes 27 of 87.

The job now runs two test runs at a time with two workers each. That is still at most four test processes on four cores,
so a test that holds a time limit has as much of a core as before, and the last test run has two workers.

Not measured yet: the times after the change come from its own pull request and merge group.
