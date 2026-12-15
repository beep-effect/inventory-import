---
type: Decision
title: "Gate 11 validates encoded stored items (decision 49)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Encoded StoredItem reads — Validate the 155 encoded StoredItem reads members actually receive, passing tenant and creating confirmation (batchId, at) alongside via stdin; keeps the proof aligned with catalog contract schemas and Boundaries.check.ts."
  - "Raw D1 columns — Validate raw SQLite/D1 storage rows directly, which shifts gate 11 onto the storage layout and requires revising the goal's proof and boundary."
recommended: "Encoded StoredItem reads — Validate the 155 encoded StoredItem reads members actually receive, passing tenant and creating confirmation (batchId, at) alongside via stdin; keeps the proof aligned with catalog contract schemas and Boundaries.check.ts."
answer: "Encoded StoredItem reads — Validate the 155 encoded StoredItem reads members actually receive, passing tenant and creating confirmation (batchId, at) alongside via stdin; keeps the proof aligned with catalog contract schemas and Boundaries.check.ts."
decides: goals/catalog-and-shacl
---

# Gate 11 validates encoded stored items (decision 49)

## Question

(Decision 49) What should SHACL gate 11 validate for the 155 org_prairie items (including XRR-0266, Fiberglass Crate) confirmed in Imports.slow.test.ts?

## Answer

Benjamin chose the recommended option. Validate the first 155 items returned by the store using StoredItem encoding. Send the tenant and the creating confirmation's batchId and at alongside the rows on stdin.

## Rationale

The first read in [Imports.slow.test.ts](../../../apps/inventory/test/server/Imports.slow.test.ts) includes the crate before any re-import or edit. The app owns this read and the ontology command owns validation. This keeps both packages within the [boundary law](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts). Raw D1 rows would test storage columns instead of the catalog contract.

## How to reverse

Reopen the gate 11 input contract and specify a storage-level proof and its package boundary.
