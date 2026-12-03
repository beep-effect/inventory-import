---
type: Decision
title: "The app's words are Effect Schema data: a case with typed parameters, and its text in a catalog typed by the cases"
date: 2026-12-03
state: answered
reversal: "Generate a library's message files from the catalogs (to Paraglide), or rewrite call sites to inline strings (to General Translation)."
---

Question: where the app's words live, among inline source strings extracted by General Translation (design G), a library's keyed catalog compiled by Paraglide (design P), and Effect Schema data (design W), as research/09-synthesis.md sets them out.

Answer: design W. Each thing said is a case of a tagged union with typed parameters in its context's contract; its English and Spanish are message text in catalogs typed by those cases, so a missing or extra case does not compile. "I chose; the agent recommended the same."

Rationale: one model covers screens, failures, stored text and the ontology, and the type-check and the laws can see all of it. It is the most code of ours to maintain, and the cost of parsing messages in the browser is not measured. Rejected: W's cases with Paraglide as the compiled runtime (a generator nobody has built; research/10-checked-claims.md shows Paraglide does take a locale per call, so it stays a way back), Paraglide's keyed catalog (failures and stored text become a second model of the same words), and inline strings with General Translation (stored text, the wire and the ontology are not covered).
