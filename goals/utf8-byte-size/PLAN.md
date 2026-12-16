---
type: Plan
title: UTF-8 byte sizes plan
description: Settle the scope, compare implementations, enforce the rule and migrate its callers in one pull request.
---

# Plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Inventory consumers and record decisions | done [inventory](history/2026-12-15-inventory.md) |
| 2 | Benchmark measurement and investigate typed lint support | done [measurements](history/2026-12-15-measurement.md) |
| 3 | Implement the agreed primitive, checks and fixtures | done |
| 4 | Migrate the callers and verify compatibility | done |
| 5 | Verify the change and publish one pull request | doing |

## Closing note

The text module owns one encoder. Its two functions keep byte budgets typed and numeric cursor and wire
contracts stable. The catalog measures each serialized value once and accounts for brackets and commas
when forming a piece. The new check uses TypeScript because Oxlint does not expose the checker to plugins.
It recognizes static platform calls and simple aliases. Review still covers indirect helpers, encoding choices
and whether the measured text is the text actually sent.

The [inventory and verification commands](history/2026-12-15-inventory.md) cover the consumers. After
the single pull request merges, run `bun run beep goals done utf8-byte-size` against the updated main branch.

## Publication blocker

On 2026-12-15 the orchestrator paused pushes, pull requests and hosted CI because the organization's
GitHub Actions budget was exhausted. Keep this goal active until publication resumes. Use one pull request
from `utf8-byte-size/migration`, merge through the gate and verify the result on main.
