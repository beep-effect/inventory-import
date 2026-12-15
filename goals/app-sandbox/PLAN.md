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
| 4 | Close the goal in its own pull request: update `SPEC.md` `status: done`, check every Acceptance box, add the closing note, merge through the gate, and confirm `bun run beep goals done app-sandbox`. | CI green and `bun run beep goals done app-sandbox` prints `goals/app-sandbox: complete`. | 1–3 | done |

## Closing note

[PR #1814](https://github.com/beep-effect/inventory-import/pull/1814) passed 31 checks and merged as
`72c0d23c7f`. The repository now stores an app module alongside the workflow. The loader checks that the commit
belongs to published history and reads the module by hash. A workflow-only commit keeps the existing module.
Agent code runs in a fresh isolate through the same loader. Each request starts one guest and passes only the
read-only test catalogue.

The [preview walk](history/2026-12-15-preview.md) served two pinned revisions and verified that guest code
could read the catalogue but could not write to it, use the network or reach the database. Cloudflare refused
the third subrequest and terminated sustained computation. Shorter bursts sometimes exceeded the configured
10 ms CPU budget. The host separately requests cancellation after three seconds.

The temporary test route was disabled and its wrapper removed. Two synthetic Artifacts repositories and two
private test Workers remain on the preview account. Production, billing and plan settings were unchanged.
