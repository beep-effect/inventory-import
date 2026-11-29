---
type: Decision
title: "A refusal's exact words are asserted only where the words are this repository's own"
date: 2026-11-29
state: answered
reversal: "Assert the full message in every refusal test, and accept the edits an Effect upgrade brings."
---

Question: `TestSchema`'s `failEffect` compares the whole message. A person here never reads Effect's wording; the
screens and `sayError` say our own sentences. When is a refusal's exact wording asserted?

Answer: only on the schema messages we wrote: the `expected` annotations on `Cost`, `IsoDate` and `PublicUrl`, the
upload's sentence about pieces, and the CSV and XLSX messages. Everywhere else a refusal is checked as a failure,
named per input. "I chose; the agent recommended the same."

Rationale: an Effect upgrade that rewords an issue then breaks no test that protects nothing a person reads.
Rejected: exact words everywhere; never exact words (our own messages would stay unchecked).
