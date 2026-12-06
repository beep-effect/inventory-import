---
type: Plan
title: Schema ownership migration plan
description: Record architecture choices, inventory and migrate consumers in parallel, then enforce and verify the result.
---

# Implementation plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Settle ownership, scope and naming against concrete uses. | done |
| 2 | Inventory tracked sources, classify candidates and collect unique tells. | done |
| 3 | Migrate by owner and update every caller, including tests. | done |
| 4 | Turn verified tells into deterministic checks with positive and negative fixtures. | done |
| 5 | Reconcile the standard, skills, edit hook and advisory trait. | done |
| 6 | Repeat the census, run behavioral and publication checks and establish merge readiness of the single PR. | done |

## Verification

Both ledger implementations passed their slow suites, nine cases in two files. All eight Catalog domain proof files passed. Removing each of the 16 upstream patches in turn caused its corresponding test to fail as expected. The CLI suite passed 3,241 tests across 220 files, the Inventory fast suite passed 343 tests, and the legacy sorting address suite passed 17 tests. The isolated law and edit-hook fixture checks an untracked caller in its own temporary Git repository.

The [app](APPS.md), [product](PRODUCT.md) and [tooling](TOOLING.md) reports distinguish the deterministic findings from the wider traits review. The PR's publication receipt and hosted checks establish readiness on its actual head and base.

## Publication against a failing main

Benjamin chose to keep the schema PR scoped on December 5. Compare failures on the proposed merge with an untouched checkout of the same base, repair every additional finding, and use the documented draft-publication check when the gate reports matching failures. Keep the PR open through the upstream repair and rerun the prospective merge before marking it ready.

At upstream `742e49ecc`, all 46 ledger laws ran. Ten failed with 50 diagnostics across 25 paths. The affected laws cover assertions, atom names, block files, defaults, defects, dual APIs, Effect function returns, prop types, readonly data and workflow scripts. The CI repair opened for this base is [PR #1289](https://github.com/beep-effect/inventory-import/pull/1289). Its scope and the final merge gate determine which failures remain after it lands.

The paired documentation shards returned matching diagnostics after the pre-existing Better Auth category was retained. The paired root shards reported the same eight failed tasks and the same two import violations. The draft comparator refused their output. The imports diagnostic reports 3,410 scanned files on main and 3,414 on the feature, the formatter prints its runtime, and the internals summary includes the generated Turbo log name. Recheck after the upstream repair changes those failing tasks. The schema-operations law and its nine regression tests passed on the scoped branch.

## Integration with main at `8760d26aa` (December 5, evening)

Main moved by 142 commits, mostly #1325's repository-wide data-last `pipe` rewrite. The merge conflicted in 129 files
(202 hunks). Each hunk keeps main's structure and behaviour with the branch's schema-owned names; helpers main still
called were replaced by the statics the migration introduced. Upstream's new code in cleanly merged files, mostly the
App Map's cleanup, introspection, operations and stack commands, added new inline schema operations; those moved onto
their schemas in a second pass. The vendored `LiteralKit` files carry main's source commit `aad74bf165be` with the
branch's patches, and every hash in `packages/foundation/modeling/schema/vendor.json` matches its file.

Benjamin's workstation rule of December 5 holds: no local tests, type checks or law runs. The merge is verified by
hosted CI on the pull request only, and nothing in this section was run locally. Main's own CI was queued at the time,
so the pull request opens once main is green, per the drain hold.

## Closeout (December 5)

#1365 merged at `61a1c0c26` as `cc83d6349` by bypass, on Benjamin's order to merge every open pull request while main
was red, so no run of its own head proved it. Main's run on `764a94aeb` then flagged three named structs on #1365's
lines in `packages/access/host`; their fix travelled with #1368 as `776a11994`. #1368 merged as `bda63a045`, and
main's run [47604922766](https://github.com/beep-effect/inventory-import/actions/runs/47604922766) passed all 15 jobs
with this goal's code in it. Benjamin chose to close the goal against that run
([decision](../../explorations/ideal-architecture/decisions/2026-12-05-schema-owned-operations-closes-once-main-is-green.md)).

Follow-up: `JsonValue.FromJson` in `packages/foundation/modeling/schema/src/Wire.schema.ts` offers `decodeOption`,
`decodeResult`, `encodeEffect` and `encodeResult` only; `decodeEffect`, `decodeUnknownEffect` and `encodeOption` are
added when a consumer needs them.
