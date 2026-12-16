---
type: Decision
title: "A redelivered input is the host's to skip, and no test fakes one"
date: 2026-12-15
state: answered
chose: orchestrator
asked: delegated
options:
  - "Rest on the library"
  - "Fake a redelivery in a test"
recommended: "Rest on the library"
answer: "Rest on the library"
decides: goals/alchemy-domain-uptake#5
---

**Question:** host-25 of the [inventory](../../../goals/alchemy-domain-uptake/INVENTORY.md) asks that the same input
handed to `ImportHistoryWriter` twice appends once. The library already guarantees it: each append's origin is the
input's `[position, appends]` (`Model.ts`, `append`; the count is the input's own, `Kernel.ts`, `InputMetaValue`), and
a write whose origin is not after the stream's last is dropped (`InMemory.ts`, `admitStreamWrite`), which the
deployed host's store calls too (`DurableObjects.ts`). Delivering one input twice in a test would mean building it
through the library's internal `InputMeta`. Is the check the library's guarantee, or a test that fakes a redelivery?

**Answer:** the orchestrator chose the recommendation: the check rests on the library's own guarantee, and no test
fakes a redelivery through library internals. The writer's tests prove what is the app's own, one entry per confirm
and per take-back with today's numbers; a skipped redelivery is the host's work, proved where the host is.

**Rejected.** A test that sets the library's internal input metadata by hand proves the fake, not the host, and breaks
on any change to that internal shape.

**What it changes for the person:** nothing. An import's history still holds one line per confirm and per take-back.
