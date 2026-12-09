---
type: Decision
title: "The planned matrix is built by Opus when its weekly limit resets, not sooner by another builder"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Wait for Opus on 12 Dec"
  - "This session builds it now"
  - "Grok 4.7 lane now"
recommended: "Wait for Opus on 12 Dec"
answer: "Wait for Opus on 12 Dec"
decides: goals/ci-plan
---

Step 3b rewrites `ci.yml` around the plan job and the partition table. On 2026-12-09 the usual builders were
spent: the Opus weekly limit until 2026-12-12, the Console credits of three accounts, Codex until 2026-12-12 and
Cursor's Opus until 2026-12-11.

Benjamin chose to wait. `ci.yml` gates every merge, and a weaker build risks stalling the queue as step 2's did.
Step 3b starts on 2026-12-12; the week of runs the goal's last step reads starts later by the same days. The
research for step 4 and the census baseline go on meanwhile.

The same morning `bun run beep accounts` showed the signed-in Claude subscription with weekly room left, so Opus
was not out after all: the dialog's premise was wrong, and the builder Benjamin chose was available. Step 3b was
started on Opus that day.
