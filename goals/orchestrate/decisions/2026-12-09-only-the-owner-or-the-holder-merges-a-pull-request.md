---
type: Decision
title: "Only the owning session or the current holder merges a pull request"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "The owner, or the current holder"
  - "Anyone, as today"
recommended: "The owner, or the current holder"
answer: "The owner, or the current holder"
decides: goals/orchestrate#9
---

# Only the owning session or the current holder merges a pull request

**Question.** Today any session may run `bun run beep pr merge` on any pull request. A retired or fenced orchestrator
that still believes it holds the role can merge another session's pull request. Should the gate refuse that?

**Answer.** The owner, or the current holder. Benjamin chose it; the agent recommended the same.

**Rationale.** The options offered:

- *The owner, or the current holder* (recommended): `pr merge` reads the pull request's footer and the role record;
  it goes on when this session owns the pull request or holds the current generation, and refuses otherwise, naming
  both. Owners still merge their own; a goal run's merges are unchanged.
- *Anyone, as today*: no new refusal; the fence covers only the orchestrator's own commands.

**Reverse.** A new decision; step 9's check is removed from the gate.
