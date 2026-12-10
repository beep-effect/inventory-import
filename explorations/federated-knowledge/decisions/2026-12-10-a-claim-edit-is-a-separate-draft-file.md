---
type: Decision
title: "A claim is edited in a separate draft file, and published files are read-only"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Separate draft files"
  - "Edit in place"
  - "Spike both and compare"
recommended: "Separate draft files"
answer: "Separate draft files"
---

# A claim is edited in a separate draft file, and published files are read-only

I chose; the agent recommended the same.

## Question

In the file-edit spike, where does a person or an agent make an edit to a claim? Research
[20](../research/20-files-lane-gemini-two-way-projection-formal-model.md) and
[22](../research/22-files-lane-muse-the-persons-experience.md) recommend separate draft files. Research
[17](../research/17-files-lane-opus-beep-prior-art.md) and
[21](../research/21-files-lane-kimi-adversary-and-fit.md) recommend editing the rendered file in place.

## Answer

Separate draft files. A published file is read-only and only the sync service writes it. An edit is a new small
file, one for each proposal, that the propose command turns into a `SubmitProposal` or a named refusal.

## Rationale

A constantly synced folder then never overwrites an edit in progress, and a saved edit never looks published.
The reconciler has no rendered file to diff, so it is much smaller.

## What it costs

Nobody edits the exact line they were reading. The in-place capture that beep-effect measured clean on 3,096
edits (research 17) is not used.

## Rejected options

- **Edit in place**: the sync service must hold back updates to a file with unsaved changes, and until propose
  runs the file shows the edit as if it were true.
- **Spike both and compare**: the best evidence, at the cost of two paths to build and test.

## How to reverse

A new decision that adds in-place editing, if draft files prove too awkward for people or agents in the spike.
