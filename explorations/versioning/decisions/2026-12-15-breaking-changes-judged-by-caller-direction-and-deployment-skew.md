---
type: Decision
title: "Judge breaking changes by caller direction and deployment skew"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Judge breaking changes by caller direction and deployment skew"
  - "Freeze the entire generated shape within a version"
recommended: "Judge breaking changes by caller direction and deployment skew"
answer: "Judge breaking changes by caller direction and deployment skew"
---

# Judge breaking changes by caller direction and deployment skew

## Question

Across CLI, MCP, wire schemas, HTTP OpenAPI, and Model RPC inventoried in [report 01](../research/01-surface-inventory.md), how should breaking changes be defined?

## Answer

Judge breaking changes by caller direction and deployment skew. Benjamin chose; the agent recommended the same. New code reading old input must accept every input the old contract allowed, and old code reading new output must decode and interpret it cleanly. Removing CLI flags, changing JSON keys or success exit codes, renaming MCP tools, tightening HTTP request requirements, or emitting new Model rejection tags to an old closed union all count as breaking. Additive optional output fields are compatible only where older callers accept unknown fields, tested alongside historical durable record reads and supported rollback paths.

## Rationale

Direction-aware compatibility permits safe additive evolution without breaking older callers or persisted records under rolling deployment skew.

- **Rejected — Freeze the entire generated shape within a version:** Simpler mechanically, but rejects harmless additive extensions and forces excessive parallel contract versions.

## How to reverse

Record a new decision freezing generated shapes strictly within each surface version.
