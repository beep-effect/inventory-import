---
type: Decision
title: "No registry of laws: the tiers are a table in the CLI, the root tasks are read from turbo.json"
date: 2026-11-29
state: answered
supersedes:
  - "explorations/merge-conflicts/decisions/2026-11-29-tiers-in-the-cli-rest-sorted#registry"
reversal: "Add a registry of laws to the CLI, one law a line with its tier, and have `check run --tier` read it."
---

Question: where `beep check run --tier` finds what each tier runs, now that the three `check` lines name no law. The
earlier answer put each law's tier in a registry of the CLI, one law a line; every law today is in all three tiers, so
that registry would hold 51 lines that each say "all three".

Answer: no registry. `beep check run --tier loop|ci|full` takes its package tasks from a three-line table in the CLI
(`CheckTier.schema.ts`) and its root tasks from the `//#` keys of `turbo.json`, which the sort law
(`beep laws registry-order`) keeps in name order. A new law is one task in `turbo.json` and one script, each where its
name sorts, and no list names it. "I chose; the agent recommended the same."

Rationale: the list of root tasks is already written once, in `turbo.json`, where turbo needs it; a second list in the
CLI is one more file two lanes that add a law both edit. Rejected: the registry of the earlier answer (a second list
of every law, for a tier no law yet differs in). When a law first belongs to fewer tiers, that is the time to give the
table a column.

The rest of the earlier answer stands: the three scripts are `check run --tier`, and the root's scripts and
`turbo.json`'s tasks are kept in name order by a law.
