---
type: Decision
title: "Schema descriptions and OpenAPI text stay English, and stay extractable by identifier"
date: 2026-12-03
state: answered
reversal: "Build the command that extracts each description by its identifier and writes an OpenAPI document per language."
---

Question: whether schema descriptions, schema annotations and OpenAPI text are translated; I listed them as a surface.

Answer: they stay English. Every schema already has an identity, so a later command can extract each description by identifier and produce a Spanish OpenAPI document without touching a schema. What a person sees from a schema (a field's label, a form's error) is translated through the cases and catalogs all the same. "I chose; the agent recommended the same."

Rationale: several thousand descriptions serve developers and API consumers; the person importing a file never reads them. Rejected: OpenAPI in Spanish in the second goal (thousands of machine-translated developer sentences to review and keep current), and a law that makes every description a catalog entry (every schema file changes, and every new field pays for it).
