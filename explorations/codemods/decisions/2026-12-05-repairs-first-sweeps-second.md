---
type: Decision
title: "Repairs for refusing laws come first, ledger sweeps second, one engine later"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Repairs first, sweeps second"
  - "Check speed first"
  - "All three as one goal"
recommended: "Repairs first, sweeps second"
answer: "Repairs first, sweeps second"
---

# Repairs first, sweeps second, one engine later

## Question

`bun run beep laws` has 98 commands and about six repair code (`sort-imports`, `type-imports`, `encoded`, `imports`,
`identity`, `docs fix`). The rest refuse, and whoever wrote the code repairs it by hand. Which aim does the
exploration serve first?

## Answer

Benjamin chose "Repairs first, sweeps second"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Repairs first, sweeps second.** Refusing laws get a fix, so a refused change is repaired by a command and not by
  an agent's round trip. Then codemods empty the ledgers by sweep. Moving the laws onto one faster engine is
  researched in this packet and built in a later goal.
- **Check speed first.** Fold the laws that each parse the tree on their own into fewer passes, and add fixes on the
  new engine afterwards. The largest gain in CI, while the hand-repair loop stays longer.
- **All three as one goal.** One design and no rework, but a large first goal that waits on the engine question.

Recommended: the first. The hand repair is paid on every refused edit, by every agent, and a fix removes it without
waiting on a change of engine.

## Reversing it

A new answered decision that supersedes this one, before the first goal is seeded.
