---
type: Decision
title: "No RDF is generated from the documents until something needs it; link kinds keep published names"
date: 2026-12-03
state: answered
reversal: "Add a command that prints the document graph as Turtle and a JSON-LD context with the ontology package's writer."
---

Question: is RDF (a JSON-LD context, Turtle, SHACL shapes) generated from the documents? A probe built the graph of all 943 documents twice; plain TypeScript answered every question the RDF store did, in about 2 ms, and the first SPARQL draft returned 30 wrong rows that only the TypeScript answer caught ([report 05](../research/05-a-graph-over-the-real-documents.md)).

Answer: not yet. The check and the questions run on a plain TypeScript graph built from the decoded schemas. Each kind of link is named after a published property where one fits (`dcterms:replaces` for supersedes, `prov:wasDerivedFrom` for from, `skos:broader` for a term's broader term; [report 03](../research/03-the-rest-of-the-field.md)), so an export is a mapping when a reader for it exists. "I chose; the agent recommended the same."

Rationale: nothing reads such an export today, and what would be generated checks twice what the schemas already decode. The people who run such folders report that the definition a person can read does most of the work ([report 04](../research/04-what-practitioners-say.md)). Rejected: an export beside the check now (cheap with the ontology package's Turtle writer and Oxigraph, and built for no reader); SHACL under the check (a validator of 33 or 387 packages for a second copy of the shapes).

This leaves erp-ontology's choice of `shacl-engine` for its own SHACL slice as it stands: that is the records' graph, not the documents'.
