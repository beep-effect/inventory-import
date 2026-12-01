---
type: Decision
title: "Catalog/host's defects lane splits at its ports: what needs no port change first, its storage after schema-and-unions lane h"
date: 2026-12-01
state: answered
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) types a storage failure as the kernel's
`StorageUnavailable`, declared by the ports and carried by the handlers
([decision](2026-12-01-a-storage-failure-is-one-kernel-refusal.md)). The orchestrator's plan gave `catalog/host` one
pull request, touching `catalog/domain` only for port signatures, while schema-and-unions lane h works in
`catalog/domain`. Measured on `main` at 2d079abc: the 11 catalog storage ports declaring `StorageUnavailable` break 89
places in 21 `catalog/domain` files (48 in `Imports.handler.ts`; the `ConfirmPress` and `ConfirmPlanExpiry` rules;
the `DraftRows`, `ImportBatches` and `ItemRows` projections; the `CreateItems` and `TakeBackItems` sagas; six queries;
three memory stores), and from there the catalog contract's endpoints, `apps/inventory`, `apps/model`'s sweep and
`catalog/web`. The allowance's `uncounted` answer and the six model-Worker refusals need `catalog/domain`'s ports,
handlers and the contract too. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the
orchestrator chose the recommendation. Benjamin can supersede it.

- Question: how does `catalog/host` go?
- Answer: "Split host in two (Recommended)". The first pull request, now, touches `catalog/host` only: the places that
  need no port change. The second, once lane h has merged: the ports with their handlers, model blocks and contract,
  the host's storage places, `SessionLookup.memberNow`, `uncounted` and the six refusals, with `catalog/domain`'s own
  18. Lane j and the second pull request both work in `catalog/host`; whichever lands second merges `main` in.
  Catalog's proofs, Verify and its lock read `catalog/domain`: if the lock changes, the second pull request says so,
  and it is not regenerated to pass.
- Rejected: the whole carry in one pull request tonight (it collides with lane h in `Imports.handler.ts` and the
  rules); holding the catalog lane until lane h merges (lane j waits longer).
- Where: `packages/catalog/host/ledgers/or-die.json`; [reference-grade PLAN](../../../goals/reference-grade/PLAN.md),
  "Step 6, defects".
- Reverse: a new decision for one pull request across `catalog/domain` and `catalog/host`.
