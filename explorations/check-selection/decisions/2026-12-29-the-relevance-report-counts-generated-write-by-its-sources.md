---
type: Decision
title: "The relevance report counts generated:write as needed when a source it reads changed"
date: 2026-12-29
state: superseded
chose: orchestrator
asked: delegated
decides: goals/check-relevance
options:
  - "Needed when a source it reads changed"
  - "List it as reading the whole tree"
  - "Leave the count as it is"
recommended: "Needed when a source it reads changed"
answer: "Needed when a source it reads changed"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-29-the-relevance-line-is-judged-by-declared-inputs-alone"
---

# The relevance report counts generated:write as needed when a source it reads changed

## Question

`generated:write` writes every package's drift test and doc examples from the package's sources. Its inputs in
`packages/patches/turbo.json` leave those sources out on purpose: a task that waits for it takes its hash, so naming them would give every
package's check, tests and build a new hash on any edit. The relevance report reads a task's inputs, so it called the task's time not needed even
when the change touched a source it reads. That was the largest single name in the report, 253 of 621 minutes. How should it count?

## Answer

The orchestrating session chose "Needed when a source it reads changed", under Benjamin's rule that a missed target is fixed.

- A change that touches a file the task reads, a package's TypeScript under `src/`, its `package.json` or a `tsconfig` file beside
  it, needs the task.
- A change that touches none of them does not, and its minutes stay in the count.
- Only this task is judged so. A task that waits for it is not reached through it: each package's own sources are among the inputs of
  its own tasks already.
- `patches:installed` is counted as before, and so is a job's setup time.

## What it changes and what it does not

The counting changed and the cost did not: no run is shorter or cheaper for it. The same runs, those of the pull requests merged from
2026-12-29 13:34 to 20:00 UTC (6,063 billed minutes), read both ways:

| | Before | After |
| --- | --- | --- |
| Share the change could not fail | 17.3% | 11.6% |
| Minutes behind it | 1,046.4 | 703.0 |
| of them forced | 433.3 | 378.2 |
| of them with no cache result | 538.2 | 249.9 |

The line is 10%. What is left over it is real work, for the goal to leave out.

## How to reverse it

Remove the task from the table of tasks that read more than their inputs name (`Relevance.rules.ts`).
