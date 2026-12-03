---
type: Decision
title: "English is the source language and Spanish is the one language the first goal ships"
date: 2026-12-03
state: answered
reversal: "Add a catalog for another language; no code changes if the design holds."
---

Question: which languages the first internationalization goal ships beside English, the source.

Answer: Spanish only: `es`, with `es-MX` as its regional form. More languages are added later by adding catalogs. "I chose; the agent recommended the same."

Rationale: one real second language proves every surface end to end and keeps the review of domain terms small. Rejected: Spanish, French (Canada) and Portuguese (Brazil) together (three sets of terms to review before anything ships), a pseudo-locale alone (no real translation proves the pipeline), and ten or more languages by machine (wrong domain terms nobody here can read).
