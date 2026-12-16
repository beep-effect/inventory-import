---
type: Decision
title: "JSON-LD property value tags only the decoded side"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Tag decoded side only"
  - "Tag both wire and decoded sides"
  - "Exempt JsonLdPropertyValue in unions:check"
recommended: "Tag decoded side only"
answer: "Tag decoded side only"
decides: goals/modeling-ports
---

# JSON-LD property value tags only the decoded side

## Question

In `@beep/rdf`, `JsonLdPropertyValue = S.Union([JsonLdReferenceValue, JsonLdLiteralValue])` fails `unions:check`
(SF-6) because W3C JSON-LD 1.1 node-reference (`{ "@id": ... }`) and literal-value (`{ "@value": ... }`) objects carry
no shared discriminator field. Should we tag the decoded side only while keeping the W3C JSON-LD wire shape, tag both
wire and decoded sides, or exempt `JsonLdPropertyValue` in `unions:check`?

## Answer

"Tag decoded side only". `JsonLdReferenceValue` and `JsonLdLiteralValue` decode via `S.decodeTo` into `_tag: "Reference"`
and `_tag: "Literal"` structs while encoding back to the exact W3C JSON-LD 1.1 wire objects (`{ "@id" }` and
`{ "@value", "@type"?, "@language"? }`). `JsonLdPropertyValue` closes with `S.toTaggedUnion("_tag")`, providing `.match`,
`.guards`, and `.cases` with no law exception and full JSON-LD wire conformance.

- Rejected: "Tag both wire and decoded sides", which departs from W3C JSON-LD 1.1 wire format; "Exempt
  JsonLdPropertyValue in unions:check", which adds an exception to the unions law.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: remove the `S.decodeTo` transforms and `S.toTaggedUnion("_tag")` and add a `unions:check` exception.
