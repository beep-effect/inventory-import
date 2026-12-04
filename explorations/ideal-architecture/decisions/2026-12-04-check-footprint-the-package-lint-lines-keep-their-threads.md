---
type: Decision
title: "The packages' lint lines keep oxlint's own thread count until a lint task is measured"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Not now, measure first"
  - "Yes, all 40 now"
recommended: "Not now, measure first"
answer: "Not now, measure first"
decides: goals/check-footprint#4
---

I chose that step 4 of [check-footprint](../../../goals/check-footprint/PLAN.md) bounds only the oxlint runs the
CLI starts itself, with `--threads` from the run's share. The 40 packages' `lint` scripts
(`oxlint --quiet src test`) stay as they are until step 1's recorder has measured what a lint task costs. The agent
recommended the same.

oxlint starts about 105 threads on my workstation and takes a count only from `--threads`. Its threads are mostly
idle, and changing 40 scripts moves 40 packages' hashes for a cost nobody has measured.

Turned down: passing `--threads` to all 40 now.
