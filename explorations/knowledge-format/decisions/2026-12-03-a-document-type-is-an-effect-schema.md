---
type: Decision
title: "A document type is declared as an Effect Schema; whatever the standard needs beside it is generated"
date: 2026-12-03
state: answered
reversal: "Declare the types in the chosen standard's own files and let its tool check them."
---

Question: where is it declared what a Decision, a Goal or a glossary term must carry? The erp-ontology packet already decided that TypeScript is its only hand-written source and all Turtle is generated ([report 02](../../erp-ontology/research/02-schema-as-source.md)).

Answer: a document type is an Effect Schema in the tooling package, as schema-first asks. Any JSON-LD context, SHACL shape or Turtle the chosen standard needs is generated from it, never written by hand, and the check is the repository's own command. A standard that needs hand-written shapes is scored down. "I chose; the agent recommended the same."

Rationale: one hand-written source, the same rule the vocabulary follows, and no script or second validator beside the laws (commands-only). Rejected: the standard's own files (for Vault-LD a shared hand-written `@context`), which is less to build and a second source beside the schemas; and leaving it to the research, which would have had the formats scored without the constraint that most separates them.
