---
type: Plan
title: "app-sandbox, plan"
description: Dynamic Worker sandbox schemas, AppLoader contract, loader Worker loading from AppRepository, and agent-code isolation verification.
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. The [builder-runtime brief](../../explorations/builder-runtime/BRIEF.md#map)
sets the Dynamic Worker scope and places `app-sandbox` directly after `app-history`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Define `PublishedApp` and `SandboxLimits` schemas and the `AppLoader` Effect service contract (`schema-first`), plus an in-memory adapter and shared contract suite. | Schema encode/decode tests and `AppLoader` in-memory contract suite pass. | `app-history` (done) | done |
| 2 | Implement the Dynamic Worker loader Worker (`ModelWorker.main.ts` / `Inventory.stack.ts` Alchemy pattern) loading a committed revision from `AppRepository` with `globalOutbound: null` and one read-only test action binding. | Isolation tests/checks prove outbound network refusal, missing/disallowed binding refusal, version isolation across two revisions, and read-only action success. | 1 | done [proof](history/2026-12-15-preview.md) |
| 3 | Exercise agent-written code execution through the same `AppLoader` / Dynamic Worker mechanism with `SandboxLimits` refusal checks and preview/test-account verification (no production or billing changes). | Preview/test-account walk + refusal tests confirm agent code runs under the same limits and no unapproved access succeeds. | 2 | done [proof](history/2026-12-15-preview.md) |
| 4 | Close the goal in its own pull request: update `SPEC.md` `status: done`, check every Acceptance box, add the closing note, merge through the gate, and confirm `bun run beep goals done app-sandbox`. | CI green and `bun run beep goals done app-sandbox` prints `goals/app-sandbox: complete`. | 1–3 | todo |

## Current blocker

None (`workflow-table` and `app-history` are done, and `workers_paid` was verified on the preview/test account during `app-history`).
