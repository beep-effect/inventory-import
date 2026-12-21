---
type: Goal
title: Route new agents by task and available capacity
description: Choose a model and account for inventory-import launches, prove isolation in both scheduled loops and document the separate fleet work.
status: done
from: explorations/account-pool
---

# Route new agents by task and available capacity

## Objective

[Benjamin requested this goal directly](../../explorations/account-pool/decisions/2026-12-14-open-agent-routing.md).
An unpinned launch should select the same eligible provider, model and effort whether an agent follows the guide
or a command starts the work. A broken CI assertion starts on Astra. Reducing CI back-pressure starts on Neon.
The [plan](PLAN.md) separates launch selection from recovery of a thread already running.

## Non-goals

- No edits to beep-effect, the T3 Code fork, global instructions, machine settings or enrollment. No new sign-ins,
  billing changes, worker deployment or change to live `usageLimitFailover`.
- No rewrite of provenance, completed work, historical examples or unrelated application model choices.
  No change to the orchestrator lease, loop schedules, review independence or publication authority.

## Constraints

| General rank | Efficiency rank | Model | Route and required option |
| --- | --- | --- | --- |
| 1 | 2 | `gpt-6.3-astra` | ChatGPT via Codex, `reasoningEffort: "medium"` |
| 2 | 1 | `gemini-pro-orchestrator-neon` | `antigravity` |
| 3 | 3 | `claude-fable-5-2` | Claude plans, `effort: "medium"` |
| 4 | 4 | `claude-opus-5-6` | Claude plans, `effort: "high"` |

Use the requested outcome, including mixed objectives. Check selection and relevance, CI speed, back-pressure,
profiling, benchmarks, throughput, memory, bundle, query and cost optimization qualify. Respect explicit pins and
binding harness instructions. Surface conflicts before launch. Do not treat bad output or ordinary errors as limits.

Check local capabilities and account headroom. Prefer remaining capacity within each tier, counting each underlying
plan once. Verify stale limits before excluding a route. Skip unavailable, incompatible or exhausted routes.
After plans and Antigravity, repeat the order on permitted credits only with proven model and effort mapping.
An OpenAI credit route offering only 6.2 cannot fill the Astra tier. Console uses grokc. Wait for the earliest
reset when every eligible route is spent. Report why no launch is possible when none is compatible.

## Acceptance

- [x] In the CLI package, `bun run test AgentRouting` proves both orders, mixed and ordinary CI work, missing
  or limited Neon, alternate accounts, stale data, exhaustion, incompatible efforts, credits last, explicit pins,
  binding conflicts and ordinary failures. Assert the exact provider, model and adapter options or refusal reason.
- [x] In the CLI package, `bun run test:second OrchestratorWake` proves a single successor with coherent defaults
  and explicit overrides. `bun run beep orchestrator sweep --help` agrees. The domain dispatch test in
  `bun run test AgentRouting` chooses before entering Claude and keeps Fable medium for its native domain agent.
- [x] In the CLI package, `bun run test DocLoop` proves subscription-only, workstation-only, tool-free structured
  lens, verification and fixing with no saved session or MCP, validated replacements and actual model attribution.
  In agent-record, `bun run test Loop` proves subscription-only private assessment with file tools only, no shell,
  web, MCP, inherited secrets or persistence. Both suites reject unsafe adapters before sending input.
- [x] Local T3 thread details and runner output in a sanitized plan history show synthetic Astra and Neon launches
  and each changed runner, including successor, domain dispatch, documentation stages and weekly assessment.
  Record invocation, selected route, effective options, isolation evidence and outcome. Use disposable inputs
  and a simulated lease. No real replay text, production actions, live claims or model calls in CI.
- [x] `bun run beep docs check` and `bun run beep docs packet goals/agent-routing` pass. Compare the guides,
  skills and generated help against the tested examples. The linked history includes the five-host handoff,
  current server order, capability gaps, proposed validation and rollback, with live recovery unchanged.

## Decisions

- [Scope and fleet boundary](../../explorations/account-pool/decisions/2026-12-14-local-routing-and-fleet-handoff.md)
- [Efficiency objectives](../../explorations/account-pool/decisions/2026-12-14-efficiency-leads-with-neon.md)
- [Model and account order](../../explorations/account-pool/decisions/2026-12-14-launch-order.md)
- [The last Claude tier is Opus 5.6](../../explorations/account-pool/decisions/2026-12-21-the-last-claude-tier-is-opus-5-6.md)
- [Credits](../../explorations/account-pool/decisions/2026-12-14-credits-after-plans.md)
- [Automation and domain work](../../explorations/account-pool/decisions/2026-12-14-route-automation.md)
- [Local proof](../../explorations/account-pool/decisions/2026-12-14-routing-proof.md)
- [Precedence](../../explorations/account-pool/decisions/2026-12-14-routing-precedence.md)
- [Execution boundary](../../explorations/account-pool/decisions/2026-12-14-routing-packet-only.md)
