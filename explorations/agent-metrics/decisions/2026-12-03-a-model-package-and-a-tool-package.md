---
type: Decision
title: "The record is two packages: a model the Worker and the CLI share, and a tool that runs on the machine"
date: 2026-12-03
state: answered
reversal: "Fold the model into the tool package and let the Worker import its schema modules by subpath, or move all of it into a context."
---

Question: where do the five layers' schemas, the four ports and their implementations live? The ingest Worker in
`packages/infra` must decode manifests and receipts and cannot load Node code, and the record must stay liftable to
beep-effect ([built here, liftable](2026-12-03-built-here-liftable.md)).

Answer: a model package and a tool package. `@beep/agent-record-model` (family foundation, kind modeling) holds the
five layers and the four ports, with no Node code; the Worker and the CLI both import it. `@beep/agent-record`
(family tooling) holds capture, redaction, the outbox and the rebuild on the machine, behind
`bun run beep agents …`. `@beep/duckdb` (family drivers) comes at step 5 as the reader of tables. Each is made with
`bun run beep create-package`. "I chose; the agent recommended the same."

Rationale: the Worker shares the model's schemas without reaching Node code, and the two packages lift together.
Rejected: one tooling package (infra would import a tooling package, which the boundaries law may refuse); an
`agents` context (`@inventory/agents-*` names the record after this app); everything inside the repository's CLI
(least liftable, and the Worker cannot import the CLI).
