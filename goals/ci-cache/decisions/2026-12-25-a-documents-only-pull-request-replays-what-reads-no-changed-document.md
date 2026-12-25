---
type: Decision
title: "A documents-only pull request replays every cacheable task that reads none of the changed documents"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Reword it"
  - "Prove it as written"
  - "Leave the box open"
recommended: "Reword it"
answer: "Reword it"
---

# A documents-only pull request replays every cacheable task that reads none of the changed documents

**Question.** The last open box of the [SPEC](../SPEC.md) has two halves. The half about a commit checked on the
workstation is met. The other said that a pull request that touches only documents "replays every cacheable task of the
check", which is not true as written. How should that half be settled?

**Answer.** Reword it. I chose; the agent recommended the same. The half now asks for every cacheable task that reads
none of the changed documents. **This lowers what the goal first asked for.**

**Rationale.** That is what the cache can do on a first run. In
[nine recent documents-only pull requests](../history/2026-12-25-documents-and-the-checked-commit.md#documents-only-pull-requests),
221 tasks replayed and 57 ran again. Each of the 57 reads a file that had changed, so it has to look at it. None of the
221 does.

**Limits.** Only this half is lowered. The other still asks for all of the check's cacheable tasks and the proofs. It
said "those tasks", which would now point at the smaller set, so the SPEC spells it out.

**Rejected.**

- Prove it as written.
- Leave the box open.
