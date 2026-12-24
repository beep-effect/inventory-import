---
type: History
title: Block new missing companion directions
description: Hosted evidence for the two callers and the transition from advisory reporting to a merge-base comparison.
---

# Block new missing companion directions

[Step 2](../PLAN.md) merged in [#1908](https://github.com/beep-effect/inventory-import/pull/1908).
[Hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/49619619214) passed on
`951e887d00`, including the CLI suites and documentation laws. The
[fixtures](../../../packages/tooling/tool/cli/test/DocCompanionLinks.test.ts) invoke the
`check:changed` and `beep laws doc-links` handlers in a temporary Git repository. Turbo is
a stand-in for package dispatch. The compiler, link resolver and comparison are real.
The fixtures compare output, defer a foreign target and change a destination behind an unchanged relay.

## Step 3

The [workspace gate](https://github.com/beep-effect/inventory-import/blob/d941dab3d9477d0d0430d47b2f19b45ac1aeeceb/packages/tooling/tool/cli/src/commands/Laws/DocCompanionBase.task.ts)
uses the repository's [comparison commit](../../../packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts).
It runs the proposed checker twice. A detached checkout supplies the base declarations and
their own workspace links. The current checkout supplies the proposed declarations, including
untracked modules locally. The gate needs no committed allowance file.

A [gap](../../../packages/tooling/tool/cli/src/commands/Laws/DocCompanionLinks.rules.ts) retains
the declaration file, both qualified record IDs and direction. An offset change is harmless.
Repairing one direction cannot pay for losing the reverse direction. A move or rename creates
a new obligation. The diagnostics point at the proposed declaration.

The workspace gate now refuses an unavailable comparison or an ambiguous endpoint for a proven
direction. Unproven candidates such as the [runtime aliases](../../doc-link-inventory/history/2026-12-15-census.md)
remain in the inventory diagnostics. The focused local report still defers incomplete evidence.
DOC-9 continues to reject invalid written links independently.

## Evidence boundaries

The comparison clears inherited Git location variables for its child processes and checks
that the workspace root equals the detached checkout before installing dependencies.
Compiler source files must belong to their own tree, apart from TypeScript's default libraries.

Both scans must classify candidate schema types, records, owners, ambiguous declarations and
module symbols. A diagnostic in these categories prevents comparison even when the inventory
could not construct a directed ID. Unresolved re-export aliases, wildcard barrels and star
conflicts remain review leads because they do not establish a schema and an encoded input.

Hosted verification of the regression cases is pending.
