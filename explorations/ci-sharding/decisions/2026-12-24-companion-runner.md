---
type: Decision
title: "The companion comparison runs alone"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Give it a runner"
  - "Keep one runner"
recommended: "Give it a runner"
answer: "Give it a runner"
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-10-the-documentation-laws-build-their-models-in-one-pass#declining a second runner for the companion comparison"
decides: goals/ci-plan#4
---

# The companion comparison runs alone

Benjamin chose "Give it a runner" in the December 24 dialog. The agent recommended the same.

The two workspace scans reached 13.3 GiB resident on a 16 GB runner. Keep the shared model pass and put the uncached comparison on a separate CI runner. The first run must establish its time and peak memory.
