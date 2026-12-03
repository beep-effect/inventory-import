---
type: Decision
title: "A machine-drafted term is projected under a draft predicate; skos:prefLabel appears only once it is ratified"
date: 2026-12-03
state: answered
reversal: "Change the projector to write drafts as skos:prefLabel with a mark beside them; no data moves."
---

Question: how a machine-drafted Spanish term is written in the generated ontology, given that drafts ship marked until reviewed.

Answer: a draft is written under our own draft-label predicate with its language tag (and a draft definition likewise); `skos:prefLabel` in that language is written only once a reviewer ratifies it. Screens show the draft with a 'machine translation' mark. "I chose; the agent recommended the same."

Rationale: a consumer of the Turtle cannot take a draft for a ratified name, which FOLIO's data invites (research/06-multilingual-ontology.md). Rejected: the preferred label at once with a separate mark (a consumer who ignores the mark is misled), and SKOS-XL label resources (heavy for 116 terms, and few tools read them).
