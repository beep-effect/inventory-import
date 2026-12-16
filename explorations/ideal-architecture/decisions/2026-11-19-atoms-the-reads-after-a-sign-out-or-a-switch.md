---
type: Decision
title: "Session reads after sign-out and organization switches"
date: 2026-11-19
state: answered
chose: benjamin
asked: dialog
options:
  - "Keyed reads, and drop them on sign-out"
  - "Keep keyed reads until they expire"
  - "Start a new registry"
recommended: "Keyed reads, and drop them on sign-out"
answer: "Keyed reads, and drop them on sign-out"
governs:
  - packages/access/web/src/Session/Session.atoms.ts
---

Each read belongs to one member and organization. Signing out drops that person's cached rows immediately.
Switching organizations keeps the same person's reads for five minutes so switching back can show those rows
without another fetch.

Benjamin selected keyed reads with eviction on sign-out. [Recorded answer](../DECISIONS.md#2026-11-19--atoms-the-reads-after-a-sign-out-or-a-switch)
