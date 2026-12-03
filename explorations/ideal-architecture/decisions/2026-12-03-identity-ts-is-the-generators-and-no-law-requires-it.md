---
type: Decision
title: "identity.ts is the generator's, and no law requires it"
date: 2026-12-03
state: superseded
superseded_by:
  - "explorations/identity/decisions/2026-12-03-every-owned-workspace-has-identity-ts"
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

`bun run beep create-package` writes `src/internal/identity.ts`, and the identity decision assumes every package
has one. 16 workspaces have none, 4 of them vendored; `packages/catalog/domain`, for one, takes its composer from
`@beep/identity/packages` directly.

- Question: should a law require `identity.ts`?
- Answer: "Generator-only, no law (Recommended)". `identity.ts` is what `create-package` writes for a new package
  and the one file a UI package's `internal/` may hold. A package that takes its composer from
  `@beep/identity/packages` needs none. Nothing changes in the 12 of ours without it.
- Rationale: requiring it means re-pointing 12 packages' modules for no change a reader sees, with every identity
  string at risk. Rejected: "Required everywhere" and "Required in new packages only" (one more ledger).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), step 5 (the standard's PS-14 says so),
  step 13 (`laws internals` drops the rule `no-identity`).
- Reverse: have the law refuse a workspace without the file.
- Superseded on 2026-12-03 by [every owned workspace has internal/identity.ts, and a law requires
  it](../../identity/decisions/2026-12-03-every-owned-workspace-has-identity-ts.md): Benjamin asked for the
  composer's use to be enforced in every package. What stands: the generator writes the file, and it is the one file
  a UI package's `internal/` may hold.
