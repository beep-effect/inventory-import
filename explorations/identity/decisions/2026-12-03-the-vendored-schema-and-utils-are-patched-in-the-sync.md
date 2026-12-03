---
type: Decision
title: "the owned package keeps the name @beep/identity, and the vendored schema and utils are patched in the sync"
date: 2026-12-03
state: answered
---

Raised by research [05](../research/05-enforcement-machinery.md), part C. He was asked by dialog, with the
recommended option first, and chose it.

`@beep/schema` and `@beep/utils` are hash-locked copies of beep-effect's. They call today's composer at 41 places
in 13 files (`create`, `annoteSchema`, `annoteError`, `make`, the template tag) and import `defect`, `$UtilsId`,
`$RepoUtilsId` and `$BeepId` from `@beep/identity`. The redesigned package replaces the vendored one.

- Question: what do those two packages call?
- Answer: "Patch them in the sync (Recommended)". The owned package keeps the name `@beep/identity`, as every
  foundation package here is `@beep/*`, and leaves the vendor sync. `bun run beep vendor sync` gets recorded source
  patches that rewrite those 13 files to the new API, each with its reason, beside its six existing patches.
- Rationale: one API in the repository. A later re-sync from beep-effect re-applies the patches and fails where the
  upstream text changed, so a drift is noticed. Rejected: "Keep a legacy module for them" (the old verbs and the old
  three-part identifiers stay alive in two packages) and "Un-vendor schema and utils too" (61 more owned files under
  every law, unmeasured, and the end of their sync).
- Reverse: port the redesign to beep-effect, re-vendor all three packages and delete the patches.
