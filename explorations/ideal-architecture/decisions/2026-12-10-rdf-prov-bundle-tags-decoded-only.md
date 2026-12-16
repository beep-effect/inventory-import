---
type: Decision
title: "ProvBundle tags only the decoded side for ProvO"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Tag ProvBundle on decoded side only"
  - "Tag ProvBundle on both wire and decoded sides"
  - "Exempt ProvO in unions:check"
recommended: "Tag ProvBundle on decoded side only"
answer: "Tag ProvBundle on decoded side only"
decides: goals/modeling-ports
---

# ProvBundle tags only the decoded side for ProvO

## Question

In `@beep/rdf`, `ProvO = S.Union([ProvBundle, ProvRecord])` fails `unions:check` (SF-6) because `ProvRecord` is tagged
on `provType` across all record variants while `ProvBundle` has `{ records, lifecycle? }` and no `provType`. Should we
keep `{ records, lifecycle? }` on the wire and add `provType: "Bundle"` on the decoded side only, add `provType` to the
wire too, or exempt `ProvO` in `unions:check`?

## Answer

"Tag ProvBundle on decoded side only". `ProvBundle` decodes via `S.decodeTo` into a struct carrying
`provType: S.tag("Bundle")` while encoding back to `{ records, lifecycle? }` with no `provType` on the wire. `ProvO`
closes with `S.toTaggedUnion("provType")` across `ProvBundle` and the `ProvRecord` members, providing `.match`,
`.guards`, and `.cases` while keeping the upstream wire format and existing wire-encoding assertions intact.

- Rejected: "Tag ProvBundle on both wire and decoded sides", which changes the wire format of `ProvBundle` and existing
  encoding tests; "Exempt ProvO in unions:check", which adds an exception to the unions law.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: remove the `S.decodeTo` transform and `S.toTaggedUnion("provType")` and add a `unions:check` exception.
