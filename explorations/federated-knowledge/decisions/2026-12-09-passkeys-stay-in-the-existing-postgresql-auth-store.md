---
type: Decision
title: "Passkeys stay in the existing PostgreSQL auth store"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "On the existing PostgreSQL auth store where Passkey.config.ts:28 already runs (PluginStores.Enum.Postgres), avoiding a second passkey table"
  - "Add a D1 Passkey.table.ts and switch Passkey.config.ts to PluginStores.Enum.Both"
recommended: "On the existing PostgreSQL auth store where Passkey.config.ts:28 already runs (PluginStores.Enum.Postgres), avoiding a second passkey table"
answer: "On the existing PostgreSQL auth store where Passkey.config.ts:28 already runs (PluginStores.Enum.Postgres), avoiding a second passkey table"
---

# Passkeys stay in the existing PostgreSQL auth store

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same. This is a design decision only, with no account membership or live credential changes.

## Question

Where should passkeys be stored in goal 2 (`goals/knowledge-surfaces`)?

## Answer

Keep passkeys in the existing PostgreSQL auth store where `packages/access/host/src/Passkey.config.ts:28` already runs (`PluginStores.Enum.Postgres`), rather than adding a duplicate D1 passkey table.

## Rationale

Reuses the repository's existing passkey configuration and avoids maintaining dual auth tables across PostgreSQL and D1.

## How to reverse

A new decision that adds a D1 `Passkey.table.ts` and switches `Passkey.config.ts` to `PluginStores.Enum.Both`.
