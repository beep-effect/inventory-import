---
type: History
title: Generated pages in the merge index
description: Measure the merge driver's staging and failure paths against temporary Git repositories.
---

# Generated pages in the merge index

The full CLI coverage run at `e08fa50ba` reported 42 functions with measured CRAP of 30 or more.
The highest was `regeneratePages`, at 12 cyclomatic, 12 cognitive and 156.0 CRAP with no measured coverage.
Its source was unchanged on this batch's starting revision, `087c1831a`.
[Full CLI measurement](https://github.com/beep-effect/inventory-import/actions/runs/47512552596)

At `e9155445d`, five cases exercise the original task with a temporary Git repository and index. A stand-in
writes the two documentation pages. The cases cover an automatic merge with changed and unchanged page
objects, manual staging, an unstaged tracked input, an untracked standard, and a failure writing the second
page. They inspect the staged blobs and confirm that a failed write leaves the index alone.

The change gives index reads one shared error path and groups the two checks for unstaged input. The task
still generates each page in order and stages the named paths after both writes succeed.

The first hosted comparison exposed a fixture error in three assertions that read the working tree. The
corrected test-only revision `2532f28ea` uses the repository service's text reader and checks the same strings.
The staged-blob assertions still use Git directly.
