---
type: Decision
title: "The code does not say whose models my private launcher runs"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep it out"
  - "Name it in the code"
recommended: "Keep it out"
answer: "Keep it out"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/PrivateModelList.schema.ts
---

# The code does not say whose models my private launcher runs

**Question.** A session of my private launcher is recognised by how the names of its models begin. That beginning names
the provider. May it stand in this public repository?

**Answer.** Keep it out.

**Rationale.** Which provider I use for private work is nobody's business, and the code only needs the word on the
machines that capture.

**What follows.**

- The word is read from a file of each machine's own, `private-models.json`, in the folder of the settings that the
  command reads. The tests use an invented name.
- Without that file, or with one that holds no list, `agents capture` and `agents owners` stop before they look into a
  session, and name the file. The message repeats nothing that the file held. So a machine that was not set up keeps
  nothing private by accident. `agents enroll` and `agents schedule` say that the file is missing.
- Case and the spaces around a name do not matter. A blank name is refused, because every model would begin with it.
- A machine that runs no private launcher says so with an empty list.
- Every machine that captures needs the file before it gets this version.
- The commits that had the word were rewritten before the branch was first pushed.
