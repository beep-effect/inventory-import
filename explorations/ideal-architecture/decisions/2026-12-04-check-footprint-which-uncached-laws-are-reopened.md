---
type: Decision
title: "Two cache exceptions are reopened: promises:check, and the process the ledger laws run in"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Both"
  - "Only promises:check"
  - "Only the ledger laws' process"
  - "Keep both as decided"
recommended: "Both"
answer: "Both"
decides: goals/check-footprint#9
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions#promises:check among the laws that are never cached"
---

I chose both. The agent recommended the same.

1. `promises:check` may be cached, the way `deprecated:check` already is: the installed packages' manifests are
   among its inputs, and the hash experiment shows both ways that it runs again when a type it reads changes and
   replays when none does.
2. The laws that compare their ledger with main stay uncached and keep comparing with main. They may run in one
   process over one reading of the tree, each still reported under its own name. Their per-law times in turbo's
   record are given up.

This narrows two earlier settings and leaves the rest of each standing:
[the cache exceptions](2026-12-03-preserve-the-existing-cache-exceptions.md) still hold for every other uncached
law, and ci-speed's non-goal "no single process for the laws" still holds for the laws that can be cached, whose
per-law cache was its reason. No law that reads git is cached.

What it rests on: 101 tasks run on every check whatever changed. `promises:check` missed in all 430 recorded runs,
at a median of 62 s. Each of the 46 ledger laws is a fresh process that lists and parses the tree again
([audit](../../../goals/check-footprint/AUDIT.md), "The floor every check pays").
