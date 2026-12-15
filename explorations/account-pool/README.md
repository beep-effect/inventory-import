---
type: Exploration
title: An account pool for every machine
description: How each Claude plan, Console credit pool and ChatGPT plan becomes its own signed-in T3 Code instance on every machine, with a spent thread moved to the next account.
status: graduated
stage: graduated
next: The account pool is built. Agent routing awaits a separate implementation launch.
---

# An account pool for every machine

Benjamin has four Claude plans, four Console credit pools and two ChatGPT plans, and each machine holds one sign-in
a vendor. [His request](CAPTURE.md) is that work goes on for days without him signing in, switching accounts or
approving anything. [Today's state](research/01-current-state.md), [the vendors' docs and similar
projects](research/02-vendor-docs-and-similar-projects.md) and [what T3 Code gives an account and what moves a
running thread](research/03-t3-code-instances-and-switching.md) are read. The [brief](BRIEF.md) is approved.

## Decisions

The [switch lives in the T3 Code fork's server](decisions/2026-12-09-the-switch-lives-in-the-t3-code-forks-server.md).
A spent account [falls to its vendor, then the credits, then the other
vendor](decisions/2026-12-09-a-spent-account-falls-to-its-vendor-then-credits-then-the-other-vendor.md). The credits
[run through grokc](decisions/2026-12-09-credits-run-through-grokc-never-the-claude-harness.md), against the
recommendation and confirmed by a test. Each ChatGPT plan is [a managed
connection](decisions/2026-12-09-chatgpt-plans-are-t3-codes-managed-connections.md). Each Claude plan is [one
setup-token on every machine](decisions/2026-12-09-one-setup-token-a-plan-on-every-machine.md). The pool goes on
[every machine but grok-bot](decisions/2026-12-09-every-machine-but-grok-bot.md), its secrets [written once into T3
Code's store](decisions/2026-12-09-secrets-are-written-once-into-t3-codes-store.md), by [a command in
beep-effect](decisions/2026-12-09-the-command-lives-in-beep-effect.md).

The shared MCP servers [go in T3 Code's own list](decisions/2026-12-09-shared-mcp-servers-go-in-t3-codes-list.md).
Each Claude plan and credit pool is [also a command](decisions/2026-12-09-each-claude-plan-and-credit-pool-is-also-a-command.md).
A spent pool [waits for the earliest reset](decisions/2026-12-09-a-spent-pool-waits-for-the-earliest-reset.md).
Benjamin [approved the brief](decisions/2026-12-09-the-account-pool-brief-matches.md).

The [account pool](../../goals/account-pool/SPEC.md) is built. [Agent routing](../../goals/agent-routing/SPEC.md) governs new launches once implemented.

## Trail

- 2026-12-09 — Opened from [Benjamin's request](CAPTURE.md). Read the workstation's wrappers and sign-ins, the T3 Code fork's provider and orchestration code, `beep accounts`, and the vendors' docs.
- 2026-12-09 — Benjamin chose the switch's home, the order, grokc for the credits (tested: the Claude harness answers "Credit balance is too low"), managed ChatGPT connections, one setup-token a plan, five machines, T3 Code's secret store and beep-effect for the command. Drafted the brief.
- 2026-12-09 — Benjamin chose T3 Code's MCP list, a command per account and the wait at the earliest reset, and approved the brief. Graduated to the goal account-pool. `grokc` under the Local ACP command driver answered in a thread on DankStation.
