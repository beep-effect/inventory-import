---
type: Decision
title: "The relevance line is judged by declared inputs alone"
date: 2026-12-29
state: answered
chose: orchestrator
asked: delegated
decides: goals/check-relevance
supersedes:
  - "explorations/check-selection/decisions/2026-12-29-the-relevance-report-counts-generated-write-by-its-sources"
options:
  - "Judge the line by declared inputs and print the other share as information"
  - "Judge the line by the sources generated:write reads"
recommended: "Judge the line by declared inputs and print the other share as information"
answer: "Judge the line by declared inputs and print the other share as information"
---

# The relevance line is judged by declared inputs alone

## Question

Benjamin set the 10% line on 2026-12-09 over the billed minutes "in jobs and tasks whose declared inputs the change did not touch"
([his answer](2026-12-09-done-is-under-ten-percent-of-billed-minutes-irrelevant.md)). An earlier decision of this day counted
`generated:write` as needed when a source it reads changed, though its declared inputs leave those sources out. That changed what the line
measures: the same runs read 11.6% instead of 17.3%. It was settled by delegation. Which share is judged against the line?

## Answer

The orchestrator chose "Judge the line by declared inputs and print the other share as information".

- `bun run beep ci relevance` and the weekly issue judge the 10% line by declared inputs, as Benjamin defined it. Over the pull requests merged from
  2026-12-29 13:34 to 20:00 UTC that is 17.3%.
- The share by the sources read is printed beside it, named as information only. No line is read on it.
- In that share `generated:write` is needed only where a source it reads changed and a task that waits for it ran. Where turbo
  replayed every one of them, nothing read what it wrote. The same window reads 15.0% so, not the 11.6% the earlier decision gave.
- Local runs are judged by declared inputs too.

**Benjamin has not been asked to change the count.** Only he can, since his answer defines it. Until he does, the number falls
only when work a change cannot fail stops running.

## How to reverse it

Benjamin answers that the line is judged another way, in a decision that supersedes this one and his of 2026-12-09.
