---
type: Decision
title: "A draft is marked ready on green CI while local checks are off"
date: 2026-12-25
state: superseded
chose: benjamin
asked: dialog
options:
  - "Accept green CI instead"
  - "I mark them ready myself"
  - "Run it here for #2393"
recommended: "Accept green CI instead"
answer: "Accept green CI instead"
superseded_by:
  - "explorations/agent-autonomy/decisions/2026-12-26-small-checks-and-screens-run-here-again"
  - "explorations/agent-autonomy/decisions/2026-12-26-a-draft-of-ours-is-ready-on-green-github-checks"
---

# A draft is marked ready on green CI while local checks are off

**Question.** How is a draft marked ready while my order against local checks stands? `bun run beep pr ready` runs every
CI step on the machine first, which the order rules out, and the hook refuses `gh pr ready`.

My order of 2026-12-25: "Compute is constrained locally please message all sessions working on inventory-import to simply
leverage CI for checks instead of competing for compute here & to use --no-verify to push up their changes & open PR's".

**Answer.** Accept green CI instead. I chose; the agent recommended the same. While that order stands, the orchestrator
may mark a draft ready directly once every CI check on its latest version is green.

**Rationale.** The merge queue still tests the head merged with `main` before it lands, so the check that
`bun run beep pr ready` asks for happens there.

**Limits.** This ends when I lift the order. The hook and the command stay as they are. It was first used on
[#2393](https://github.com/beep-effect/inventory-import/pull/2393).

**Rejected.**

- I mark each draft ready myself: every draft would wait for me.
- One full local check for #2393: it spends the compute the order protects, and the next draft would need the same
  question again.
