---
type: Decision
title: "The Result step's history lines come from the import's history stream, worded as today"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Today's lines, from the stream"
  - "Today's lines, plus reopenings"
  - "Stay on stored batches"
recommended: "Today's lines, from the stream"
answer: "Today's lines, from the stream"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** the Result step's history of confirms and take-backs moves to the `ImportHistory` stream. What does
each line carry?

**Answer:** the Result step reads the stream, and each line keeps today's words: the member's name as it was at the
time (carried on the entry, not looked up later), today's single "kept" number (kept plus kept and replaced), and
counts a test checks against what was stored. A reopening adds no line, as today. Imports confirmed since move 3 are
filled in by the deploy's backfill. The other options were a new line for each reopening, or leaving the Result step
on the stored batches with the stream unread.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they read; the lines come from a different source.
