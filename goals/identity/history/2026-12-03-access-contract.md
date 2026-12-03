---
type: History
title: The access contract sweep stopped after the identity fix
description: Nine findings remained across five source files after the source and test fixes.
date: 2026-12-03
---

The sweep began at main commit `16d187f51`. The census counted 27 legacy uses in
`packages/access/contract`. After the package marker changed, the source fix
edited 11 files and the test fix edited `AccessOpenApi.test.ts`.

Four declarations kept the old composer and each produced an R1 import finding
and an R5 declaration finding. EmailToFind takes its description from a shared
constant. Person, Membership and OrganizationChoice have ontology spreads after
the description. AccountEmail produced an R7 finding because its decodeTo
operation follows the identity annotation.

Row 3 anticipated no residual findings, so the sweep stopped under the plan's
variance rule. Before resuming, account for those description forms and verify
that AccountEmail retains its identifier and decoding behavior. The QA guide
also still refers to the old LastAdmin identifier.

## Resuming the sweep

The resumed sweep retains the original wording on all four declarations.
EmailToFind uses the existing sentence as its annotation literal. Its encoded
side and the add-person field still use the shared description. Person and
OrganizationChoice keep their class terms, and Membership keeps its Screen
mark. Each helper supplies only its ontology key, so placing the description
after the spread preserves the effective record.

AccountEmail now names the schema after decoding to Email. Its encoded
annotation names the wire component and preserves its description. The
decoded identifier is `@inventory/access-contract/AccountEmail`. Comparisons
against the baseline covered mixed case, surrounding spaces, malformed
addresses, the 254-character limit and one character beyond it, for both
AccountEmail and EmailToFind.

The complete application OpenAPI document matches the baseline byte for byte
after removing 17 titles supplied by the old access composer. Component names,
references, descriptions and constraints all match. The historical QA entry
records the LastAdmin identifier observed at its stated commit. Current
LastAdmin errors use `@inventory/access-contract/LastAdmin`.
