---
type: Decision
title: "Agents reach the verify skill by its description and by 'Look at it'"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Auto-load, and CLAUDE.md's 'Look at it' names it"
  - "Auto-load only"
  - "Manual only"
recommended: "Auto-load, and CLAUDE.md's 'Look at it' names it"
answer: "Auto-load, and CLAUDE.md's 'Look at it' names it"
---

# Agents reach the verify skill by its description and by "Look at it"

I chose; the agent recommended the same.

## Question

Trial 3 built `.agents/skills/verify-import`: it drives the sample import through Review, Confirm and the Result
step in about 45 seconds with `bun run beep app journey import-sample`, exits 1 when the counts disagree, and
caught a planted break of one count. How do agents come to use it?

## Answer

The skill loads automatically when its description matches a change to the import's screens, counts or confirm.
`CLAUDE.md`'s "Look at it" gains one line: for the import's flow, run the verify-import skill first, then look at
whatever it does not cover. The line is added once the skill is in `main`.

## Rationale

The skill replaces three to eight minutes of driving the headless browser by hand with one fixed run that checks
itself and keeps its screenshots. A description alone reaches an agent only when the words match; the rule it
serves is "Look at it", so that is where an agent looking for how to look reads it. Manual loading reaches only
the agents that already know it exists.

## How to reverse

Remove the line from "Look at it", or mark the skill manual-only in its frontmatter.
