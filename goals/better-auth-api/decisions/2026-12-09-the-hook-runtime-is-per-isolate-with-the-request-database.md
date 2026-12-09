---
type: Decision
title: "The hook runtime is one per isolate, and each request's database is provided at the hook boundary"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Isolate runtime + request DB"
  - "One runtime per request"
  - "Isolate-wide on D1, per-request on Postgres"
recommended: "Isolate runtime + request DB"
answer: "Isolate runtime + request DB"
decides: goals/better-auth-api#2
---

# The hook runtime is per isolate, with the request's database

**Question.** Better Auth's hooks and callbacks
[run on a dedicated managed runtime](2026-12-09-auth-callbacks-run-on-a-managed-runtime.md). On workerd a PostgreSQL
pool is pinned to one Worker event, so the database cannot be an isolate-wide service of that runtime. How does a
hook get its database?

**Answer.** I chose "Isolate runtime + request DB"; the agent recommended the same. One `ManagedRuntime` per isolate
holds the tracer, the logger and the settings. Each request's database (the D1 binding, or its PostgreSQL pool) is
provided from that request's context at the hook boundary, so no pool leaks across requests.

**Rationale.** The isolate-wide services are built once and shared, and the per-request part is only the one service
that must be per request. Rejected: one runtime per request, which rebuilds the tracer and logger on every request and
must be disposed at its end; isolate-wide on D1 and per-request on PostgreSQL, which gives a hook two different
shapes depending on the stage.

**Reverse.** A new decision naming another way for a hook to get its database.
