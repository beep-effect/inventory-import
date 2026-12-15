---
type: Goal
title: "app-sandbox"
description: Load published apps by pinned Artifacts version and run agent-written code inside an isolated Cloudflare Dynamic Worker with no outbound network and a single read-only action binding.
status: active
from: explorations/builder-runtime
---

# `app-sandbox`

Seeded from the [builder-runtime brief](../../explorations/builder-runtime/BRIEF.md#map) after
[`workflow-table`](../workflow-table/SPEC.md) and [`app-history`](../app-history/SPEC.md), under [the next-wave decision](../../decisions/2026-12-15-start-app-sandbox-and-catalog-and-shacl.md).

## Objective

Run each published customer app at a pinned [AppRepository](../app-history/SPEC.md) version—and code written by an inside-product agent—inside one shared Cloudflare Dynamic Worker isolation mechanism with outbound networking disabled (`globalOutbound: null`), enforced resource limits (`SandboxLimits`), and a single narrow binding offering one read-only test-catalogue action.

## Non-goals

- Designing real product domain records, mutating domain actions, or a system of record (deferred until the product domain brief).
- Workers for Platforms, containers, Cloudflare Workflows, `effect/cluster`, or a sandbox vendor other than Dynamic Workers.
- Building the UI kit description renderer (`kit-description`) or deploying to production.

## Constraints

- Define `PublishedApp` and `SandboxLimits` Effect Schemas before the `AppLoader` `Context.Service` contract and its adapters ([schema-first](../../docs/standards/schema-first.md), [effect-imports](../../docs/standards/effect-imports.md)).
- Follow [ModelWorker.main.ts](../../apps/model/src/ModelWorker.main.ts) and [Inventory.stack.ts](../../packages/infra/src/Inventory.stack.ts) for declaring and wiring the loader Worker and Dynamic Worker binding through Alchemy.
- Enforce `globalOutbound: null`, configurable CPU/subrequest/time caps (`SandboxLimits`), zero database credentials inside sandboxed code, and read-only action boundary enforcement.
- Validate on the repository's preview and test Cloudflare account (`workers_paid` confirmed in [app-history PLAN.md](../app-history/PLAN.md#workers-plan-check)); make zero billing, plan, or production changes.

## Acceptance

- [ ] `PublishedApp`, `SandboxLimits`, and `AppLoader` contract schemas, service definition, in-memory test adapter, and contract tests pass type-check and unit tests.
- [ ] The Dynamic Worker loader resolves a published app revision from `AppRepository`, executes requests inside an isolated isolate with outbound network refused, disallowed bindings/credential access refused, and the single read-only catalogue action binding succeeding.
- [ ] The same loader executes agent-written code under `SandboxLimits`, exercising CPU/subrequest/network refusal controls and preview/test-account verification with bounded per-request/per-DO concurrency documented.
- [ ] All checks pass in CI with the closing pull request merged and `bun run beep goals done app-sandbox` printing `goals/app-sandbox: complete`.

## Decisions

- [A published app runs in a Dynamic Worker](../../explorations/builder-runtime/decisions/2026-12-09-a-published-app-runs-in-a-dynamic-worker.md)
- [The app's history is built before the sandbox](../../explorations/builder-runtime/decisions/2026-12-09-the-apps-history-is-built-before-the-sandbox.md)
- [The agent slice is an agent inside the product](../../explorations/builder-runtime/decisions/2026-12-08-the-agent-slice-is-an-agent-inside-the-product.md)
- [Check Cloudflare plan read-only and seed app-history if Workers Paid is already active](../../explorations/builder-runtime/decisions/2026-12-14-check-workers-paid-then-seed-app-history.md)
- [Start app-sandbox and erp-ontology Slice 2 (catalog-and-shacl), holding kit-description for next wave](../../decisions/2026-12-15-start-app-sandbox-and-catalog-and-shacl.md)
