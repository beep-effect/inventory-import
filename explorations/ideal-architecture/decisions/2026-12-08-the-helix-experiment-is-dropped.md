---
type: Decision
title: "The helix experiment is dropped"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - Drop it
  - Keep the parked copy
  - Restore and finish it
recommended: Drop it
answer: Drop it
---

I chose; the agent recommended the same.

The helix experiment, a Helix query client ported onto Effect, had been parked as comments: its `index.ts` (4,779
lines) ended in `export {}`, and nothing imported its `internal/identity.ts`, so Fallow failed pull request #1392 on
two files no entry could reach. It ends with `bun run beep scratch drop`, whose line in `scratchpad/LOG.md` names
81fc465a6 as the last commit holding its text, and its temporary `scratchpad/tsconfig.helix-tmp.json` goes with it.
Keeping the parked copy as a Fallow entry, and restoring the port until it passed the type-check with a test, were not
chosen.
