---
type: Decision
title: "The first load's budget is Vite's chunk-size warning"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Vite warning only"
  - "Fail the build report too"
recommended: "Vite warning only"
answer: "Vite warning only"
---

# The first load's budget is Vite's chunk-size warning

## Question

With React and Effect in chunks of their own
([the split](2026-12-09-the-first-load-splits-react-and-effect.md)), should anything stronger than Vite's warning
guard the first load's size?

## Answer

Benjamin chose "Vite warning only"; the agent recommended the same (dialog, 2026-12-09).

## Options

- **Vite warning only.** The client environment's `chunkSizeWarningLimit` in `apps/inventory/vite.config.ts` is the
  stated budget, with its reason beside it. Nothing new is added, but a warning in build output is easy to miss.
- **Fail the build report too.** `bun run beep app build report` gains a budget and exits non-zero when the first
  load's brotli total passes it. That is stronger, but it adds a new option, and CI would have to run the report.

## Reversing it

A new answered decision that supersedes this one.
