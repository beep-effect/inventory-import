---
type: Decision
title: A knowledge-format sweep may keep its reviewed head when the full trees match
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Allow a verified identical tree
  - Always replace the PR
recommended: Allow a verified identical tree
answer: Allow a verified identical tree
---

Four merges advanced main while the document origin sweep was being checked. The fourth changed four other files.
Running the migration afresh on that main produced the same full Git tree as a clean merge of the reviewed sweep.

For the origin, packet-links and glossary sweeps, I chose to keep the reviewed pull request when its command has
been rerun from the latest main and the full tree IDs match. Record both heads and the common tree. A conflict or
a different tree requires a new branch from fresh main and a new run of the command. The sweep still contains
only generated output, and the repository merge gate still runs on the exact published head.
