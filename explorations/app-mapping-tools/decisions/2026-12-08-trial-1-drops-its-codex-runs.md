---
type: Decision
title: "Trial 1 drops its Codex runs"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Wait for Dec 12"
  - "Drop the Codex half"
recommended: "Wait for Dec 12"
answer: "Drop codex begin now."
decides: goals/app-mapping-tools#10
supersedes:
  - explorations/app-mapping-tools/decisions/2026-12-05-trial-1-waits-for-the-codex-runs
---

# Trial 1 drops its Codex runs

I chose against the recommendation, in my own words: "Drop codex begin now."

## Question

Step 10's Codex runs wait on Codex's usage limit, which resets on December 12, 2026, and steps 12, 14 and 17 and the
explorer's Codex walk wait with them. Wait for the reset, or change the step?

## Answer

Trial 1 is decided on its Claude Code runs. Both drivers acted inside the browser `map capture` opened and recorded
all ten states with the guard's log and the capture complete; the Playwright CLI 0.1.25 did it in 8 tool calls and
agent-browser 0.45.0 in 13, so by the brief's rule the Playwright CLI is the driver. The explorer skill is walked
from Claude Code only, and the goal's Acceptance reads that way. The work that waited on step 10 begins now.

## What is given up

Nothing shows that the driver or the explorer skill works from Codex. If a Codex lane later fails with them, that is
a new question, not a reason to reopen this one.

## How to reverse

A new decision that restores the Codex runs, run after the reset, with the Acceptance lines put back.
