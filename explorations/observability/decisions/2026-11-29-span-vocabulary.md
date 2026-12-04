---
type: Decision
title: "Three span name forms stay, and attribute keys come from one registry"
date: 2026-11-29
state: answered
governs:
  - packages/foundation/primitive/observability/src/Keys.vocab.ts#SpanKey
reversal: "Delete the registry and its law; write keys as strings."
---

Question: the house vocabulary for spans, when names take three forms (`Service.method` 131, `group.endpoint` 50,
`Aggregate.Block` 37, with 11 outliers and 20 duplicated names) and attribute keys have no home.

Answer: the three forms stay, since each marks a layer; the outliers and duplicates are fixed. Attribute keys are
one schema-first registry: OpenTelemetry's names where one exists (`db.*`, `gen_ai.*`, `http.*`), and `import.`,
`upload.`, `items.` and `app.` otherwise. Row counts use the five outcome words: `import.rows.ready`,
`.needs_a_decision`, `.cannot_import`, `.left_out`, `.already_there`. A subset of the keys is allowed as metric
labels, so an id never becomes one. "I chose; the agent recommended the same."

Rationale: a count in a trace reads as the screen does, and a renaming of some 220 spans gains a reader nothing.
Rejected: one name form for all, and attributes by hand on the top spans with no registry.

Open under it: which package holds the registry, since the drivers import no kernel today.
