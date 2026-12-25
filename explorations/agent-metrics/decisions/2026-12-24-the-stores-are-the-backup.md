---
type: Decision
title: "The stores are the backup of the threads; no nightly copy of the harness folders"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, all of them"
  - "Yes, without client sessions"
  - "No, leave the backup alone"
recommended: "Yes, all of them"
answer: "There has got to be a better solution to this."
reversal: "Add the harness folders to the nightly encrypted backup."
---

# The stores are the backup of the threads; no nightly copy of the harness folders

**Question.** The live thread files are not in the nightly backup. Should they be added to it, ahead of the other work?

**Answer.** I answered outside the options and turned the nightly copy down. The better solution is
[the stores themselves](2026-12-24-plain-files-on-r2-with-a-store-for-each-owner.md): one collector saves each new line
once, off the machine, and what it saved is both the backup and what is searched. I accepted that as the premise of the
storage question.

**Rationale.** A second full copy costs space every night and cannot be searched.

**What follows.** A thread is safe only once its store has it, so the collector runs more often than once a night, and a
restore is proven before the stores are called a backup. Secrets are stripped before a thread leaves the machine, so a
restore gives back the thread without them.
