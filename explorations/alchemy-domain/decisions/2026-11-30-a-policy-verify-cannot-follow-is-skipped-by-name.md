---
type: Decision
title: "A policy Verify's search cannot follow is skipped by name, asserted and documented with the tests that cover it"
date: 2026-11-30
state: answered
---

**Decision:** Registering `WriteOnConfirm` (catalog-18, #392) gave the model its first policy that Verify's symbolic
search cannot follow. The policy reads the import through an aggregate client. Its saga, `CreateItems`, reads the
staged plan and waits for `ItemRows`. Lane 3 let Verify leave it out with `allow: { skipped: ["WriteOnConfirm"] }`.
`TakeBackItemsOnTakenBack` (catalog-22) has the same shape. The question was whether a skip like that is acceptable
under move 3's Verify rules, or whether the policy should be reshaped so the search can follow it.

**Answer:** accept it, named and documented. I chose; the agent recommended the same. I answered in the dialog of
2026-11-30, asked by the alchemy-domain-uptake session (lane 1), after #392 had queued.

Each policy is skipped by its name in `allow.skipped` of `packages/catalog/domain/test/Catalog.verify.test.ts`. The
test asserts the exact list of skipped policies. `docs/verify.md`, "The policies the search leaves out", names each
one with the tests that run its route. Every locked rule is still required proved.

**Why:**
- Proofs are unchanged.
- The commands that close the route (`MarkItemsWritten`, `MarkItemsTakenBack`) are on the served Api, so the search
  still reaches the states after them.
- What is lost is only that no searched sequence runs the policy's own reaction, and the memory-host and Worker tests
  run it.

Rejected:
- **Reshaping the policies.** A policy's trigger carries `state` only for a view source, so an Import-sourced policy
  must read the import, or `ImportConfirmed` must carry the organization (an event change). The sagas would still read
  ports and wait on a projection.
- **Accepting it for #392 only.** That would bring every later skip back to me.

**Where:**
- `WriteOnConfirm` (#392, merged b2eee347).
- `TakeBackItemsOnTakenBack`, at catalog-22's registration.
- Any later policy of the same shape.
