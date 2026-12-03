---
type: Exploration
title: Merge conflicts
description: Which files conflict when pull requests meet on main, why, and the file layout that stops two unrelated lanes from editing the same lines.
status: graduated
stage: graduated
next: the goal `merge-conflicts` builds step 1 (decision folders, the freeze, list and move)
---

# Merge conflicts

Benjamin asked which files the merged pull requests conflicted in, how beep-effect treats the same kinds of file, and
for a way to avoid the conflicts. The census is [research/01-conflict-census.md](research/01-conflict-census.md).
The brief is [BRIEF.md](BRIEF.md). Each decision is one file in [decisions/](decisions/), named `<date>-<slug>.md`: this packet keeps no `DECISIONS.md`,
by its own first decision.

## Trail

- 2026-11-29: census of every merge commit reachable from `main` (161 of 461 conflicted; 99 of the 161 in logs,
  plans, generated files and root registries only). Round one answered: the packet's home, the old logs frozen, the
  list rendered on demand, a decision named by date and slug.
- 2026-11-29: rounds two and three answered (ledgers per package, the type test out of git, one-word plan status,
  tiers in the CLI, the sweep protocol, open branches move their entry, the census command and its target); the
  brief written and graduated to the goal `merge-conflicts`. Twelve decisions, each as recommended.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/merge-conflicts`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/merge-conflicts[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
