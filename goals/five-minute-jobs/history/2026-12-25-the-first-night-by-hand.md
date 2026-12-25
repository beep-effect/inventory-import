---
type: History
title: The first night by hand
description: What the first night on main showed after the nights were cut, the similar-code parts above all
---

`ci.yml`'s night was started by hand on main at `4dc9e28bbc` (run 51725995456), the first since the nights were cut.

## The similar-code scan

| Part | Job, seconds | Scans over 12 seconds |
| --- | --- | --- |
| 1 | 421 | 184 and 19 |
| 2 | 400 | 137 and 18 |
| 3 | 234, failed | 47 and 14 |
| 4 to 8 | under 300 | 42 to 75 together |

- **Vectors were made again.** Main's vectors were restored, yet each part spent 42 to 203 seconds on one or two scans
  where the others take three or four. Those are the slices past Fallow's limit of 10,000 functions a run. Main's own
  scan of its last five merges reads the first 10,000 in path order, so main never held the last ones.
- **Eight copies did not help.** Each part saved its vectors, 68 MB each, but the vectors are one file and a job restores
  one copy. The next push to main would have taken one part's.

Main's vector job now runs a second scan that begins with the later half of the source files (`ci similar-code-vectors`),
so its copy holds every function, and the night saves none.

**One pair had no verdict** (part 3): a test's polling helper beside the limit on an organization write. A pair neither of
whose functions a pull request changes is found only here. Its verdict is in pull request #2384.

## Not measured yet

The times with main's full vectors: from the first night after this lands. The first push to main with it makes the
missing vectors once, about ten minutes going by what the eight parts spent.
