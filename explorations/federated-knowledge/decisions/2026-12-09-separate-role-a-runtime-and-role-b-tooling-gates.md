---
type: Decision
title: "Separate Role A product-runtime gates from Role B operator-tooling gates"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Separate Product Runtime (Role A) vs Operator/Dev Tooling (Role B) gates: for product runtime, enforce OSI license, TS/Cloudflare Workers/D1/DO or clean HTTP/MCP fit, and zero external LLM authority over accepted claims; evaluate local dev/coding-agent tools on their own Role B track (matching beep-effect's July 2026 split)."
  - "Product runtime only (Cloudflare Workers, TypeScript, Effect, OSI license): score every project purely on what can run inside or port cleanly into our Workers/DO/D1/Postgres stack, ignoring local dev-tooling roles."
  - "Unconstrained architectural scoring first: rank purely on design merit and capability, noting license (e.g. SSPLv1, AGPL) and non-Workers runtime friction as annotations rather than hard disqualifiers."
recommended: "Separate Product Runtime (Role A) vs Operator/Dev Tooling (Role B) gates: for product runtime, enforce OSI license, TS/Cloudflare Workers/D1/DO or clean HTTP/MCP fit, and zero external LLM authority over accepted claims; evaluate local dev/coding-agent tools on their own Role B track (matching beep-effect's July 2026 split)."
answer: "Separate Product Runtime (Role A) vs Operator/Dev Tooling (Role B) gates: for product runtime, enforce OSI license, TS/Cloudflare Workers/D1/DO or clean HTTP/MCP fit, and zero external LLM authority over accepted claims; evaluate local dev/coding-agent tools on their own Role B track (matching beep-effect's July 2026 split)."
---

# Separate Role A product-runtime gates from Role B operator-tooling gates

I chose; the agent recommended the same.

## Question

What hard gates should govern `Adopt` and `Vendor/Fork` recommendations versus `Port` or `Leave` when evaluating peer
projects for our TypeScript, Effect v4, `@alchemy.run/domain`, Cloudflare Workers, D1, Durable Objects, and PostgreSQL
stack?

## Answer

Enforce two separate tracks matching `beep-effect`'s July 2026 scorecard:

- **Role A (product runtime for `federated-knowledge`)**: hard gates require an OSI-approved non-copyleft-trap license
  (flagging SSPLv1 and AGPL), source-buildable self-hostability, TypeScript/Cloudflare Workers/D1/DO or clean HTTP/MCP
  fit, and zero external LLM-mutated authority over accepted claims.
- **Role B (operator and coding-agent dev tooling)**: evaluated separately for local workstation and developer-workflow
  fit without leaking sidecars or incompatible licenses into the product runtime.

## Rationale

Separating Role A and Role B prevents non-OSI licenses (such as FalkorDB's SSPLv1), closed hosted engines (such as
Supermemory's API backend), or heavyweight Python/container stacks from creeping into Cloudflare Workers while still
capturing high-value local tooling insights (for example `beads`, `qmd`, or `basic-memory`) and portable algorithms.

## Rejected options

- **Product runtime only**: discards useful findings about coding-agent CLI/MCP ergonomics and local workstation tools.
- **Unconstrained scoring with soft annotations**: blurs legal and operational blockers with architectural desirability
  during build-versus-buy decisions.

## How to reverse

Record a new decision if a specific future goal approves a separate non-Workers service tier or an explicit license
exception.
