---
type: Decision
title: "A draft of ours is marked ready on green GitHub checks"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, from now on"
  - "Only these four"
  - "No, run it here"
recommended: "Yes, from now on"
answer: "Yes, from now on"
supersedes:
  - "explorations/agent-autonomy/decisions/2026-12-25-a-draft-is-ready-on-green-ci-while-local-checks-are-off"
---

# A draft of ours is marked ready on green GitHub checks

**Question.** May the orchestrator mark a pull request ready, without running every check on this computer first, once all
its GitHub checks are green?

**Answer.** Yes, from now on. I chose; the agent recommended the same. It covers every draft of ours whose GitHub checks
are all green on its latest version.

**Why it came up.** `bun run beep pr ready` runs every CI step on the machine first. On 2026-12-26 four reviewed pull
requests had become drafts (#2444 to #2447) and the computer had too little free memory for that run. My earlier leave
of 2026-12-25 had ended when I lifted the order against local checks.

**Rationale.** The merge queue still tests the head merged with `main` before it lands, which is what the local run asks.

**Limits.** Ours means a branch of this repository, never a fork. A draft that waits for a reason, written on it or held
with `hold`, stays a draft until the reason ends. A red, cancelled or unfinished check on the latest version means no.
The hook and the command stay as they are.

**Rejected.**

- Only the four of that day: the next draft would need the same question again.
- The full run here for each: they land later, and the merge queue repeats the same check.
