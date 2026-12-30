---
type: Decision
title: "A reserve is given up first when the disk is full"
date: 2026-12-30
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep 8 MB in reserve"
  - "Give up the comparison first"
  - "Only ask to free space"
recommended: "Keep 8 MB in reserve"
answer: "Keep 8 MB in reserve"
decides: goals/offline-import-readiness#4
supersedes:
  - "decisions/2026-12-21-offline-save-failures#first release replaceable comparison data and mark the resulting gap"
---

# A reserve is given up first when the disk is full

**Question.** When the disk is full during an offline save, how should the app make room?

**Answer.** I chose to keep 8 MB in reserve. The agent recommended the same. I answered the dialog at
2026-12-30T03:41:51Z.

**What I was told each option means.**

- **Keep 8 MB in reserve.** The app deletes its own filler and tries the save once more by itself. It worked in all 12
  test runs, and the operator keeps the comparison with stock. It costs about 8 MB of browser storage for each prepared
  browser. If the disk is still full after that, the app asks the operator to free space.
- **Give up the comparison first.** This keeps the earlier rule. The inventory copy moves to a database of its own so
  that it can be thrown away. It rescued 2 of 3 runs, takes about 5 seconds more to create and fill, and the review then
  shows that the comparison is missing.
- **Only ask to free space.** The app makes no room by itself. The operator frees space and presses Retry. It is the
  least to build, but every full disk interrupts the operator.

**Rationale.** The earlier rule cannot work as it was written: on a full disk, emptying the copy is itself refused, in 3
of 3 runs. [The readings](../goals/offline-import-readiness/history/2026-12-30-full-disk.md) compare the ways of making
room. I was told their limits. They lowered the browser's own limit instead of filling a disk, and they ran in Chromium
only.

**What stays.** The same in every option: the last save is kept, the unsaved edit stays on screen marked as unsaved, and
a storage problem never uploads the file.

**Reversal.** A new decision of mine that names another way to make room. The app then deletes its filler.
