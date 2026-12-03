---
type: Decision
title: "every owned workspace has internal/identity.ts, and a law requires it"
date: 2026-12-03
state: answered
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it"
---

Raised by Benjamin's request that the composer's use be enforced across the repository
([CAPTURE.md](../CAPTURE.md)) and by research [02](../research/02-unidentified-sites.md): 713 of the 1,137 nameable
declarations in our own source are in the four catalog packages, which have no composer. He was asked by dialog,
with the recommended option first, and chose it.

- Question: does every package of ours get `src/internal/identity.ts`, with a law that requires it?
- Answer: "Every owned workspace (Recommended)". The four catalog packages, usage/domain, client, ui and the apps
  each get the file, and the law refuses a workspace that declares a schema, a service or a block without one.
  Swept in the goal, with no ledger.
- Rationale: a law that can only read the packages already on the composer leaves out where the names are written
  by hand. Rejected: "Packages that declare models" (two classes of package remain) and "Keep this morning's
  decision" (catalog stays on hand-written names).
- Supersedes: [identity.ts is the generator's, and no law requires
  it](../../ideal-architecture/decisions/2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it.md),
  answered the same morning for `goals/public-surface`. Its rationale was that requiring the file "means
  re-pointing 12 packages' modules for no change a reader sees"; this goal re-points them for a reason, and the
  identity strings are shown to reach nothing stored (research [04](../research/04-stored-and-wire-exposure.md)).
  What stands of it: `create-package` writes the file, and it is the one file a UI package's `internal/` may hold.
  `goals/public-surface` steps 5 (PS-14) and 13 (`laws internals` drops `no-identity`) may land as planned: this
  goal rewrites PS-14 and brings its own law.
- Reverse: take the rule out of the identity law; the files stay.
