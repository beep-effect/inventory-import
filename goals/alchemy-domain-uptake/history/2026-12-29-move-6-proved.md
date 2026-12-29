---
type: History
title: Move 6, and what one full run after it covers
description: On December 29 the last item of the inventory landed. A full CI run on main passed after it. This page says what that run covers and what it does not show.
---

# Move 6, and what one full run after it covers

access-22 was the last open item of the [inventory](../INVENTORY.md). It landed with
[#2554](https://github.com/beep-effect/inventory-import/pull/2554), whose code is commit
[470d8bf143](https://github.com/beep-effect/inventory-import/commit/470d8bf143403063fb672895f788cc79ebf0bbe5). That is
also the last commit on `main` that changes a TypeScript file of an app or a package before the run below. Move 6 has 34 items: 24 `done` and 10
`closed` (access-12, 19, 20, 21, web-39, host-28, 29, 30, tests-33, 34).

## The run

[CI run 52575702139](https://github.com/beep-effect/inventory-import/actions/runs/52575702139), started by hand on
`main` at [14bd5b3b39](https://github.com/beep-effect/inventory-import/commit/14bd5b3b3958b1eec1676aa7f11155b7953e4257)
on December 29, 17:32 UTC. It ended as a success at 17:44 UTC: 55 jobs passed, 6 were skipped and none failed. The six
are the preview, the two Fallow jobs, the night made red on purpose, the job that starts the weekly CI relevance report
and one listed only as "Fleet".

What it runs is known from its plan:

- The plan allocated 43 of CI's 45 parts, because a run started by hand runs every part that such a run can start.
- The two it left out start on a pull request alone: the preview and the Fallow audit. Neither is part of `check:full`.
- The law `ci-partitions:check` holds that the 45 parts contain each task of the full tier and each law exactly once.
  I ran it on this tree: 45 parts, 476 units of work. The full tier holds everything `bun run check` runs.

So the run covers `check` and `check:full` on a tree that contains all ten moves. As with
[the run for the other moves](2026-12-29-the-finished-moves-proved.md), it was made after them. It does not show that
the checks passed right after each move.

## The tests move 6 names

The [audit list](../PLAN.md#inventory-audit-on-december-25) names 41 different test files for the move's items. All 41
exist at `14bd5b3b39`. For access-22, these hold the behaviour:

| Test | What it holds |
| --- | --- |
| [People.test.ts](../../../packages/access/domain/test/People.test.ts), [PeopleOnModel.test.ts](../../../packages/access/domain/test/PeopleOnModel.test.ts) | An add, a role change and a removal go to the access model. Without a set-up organization each is refused and nothing is stored. |
| [People.slow.test.ts](../../../apps/inventory/test/server/People.slow.test.ts) | The same over the site's own routes on D1: the list is read, each change is refused, and the stored rows are the same before and after. |
| [AuthTableWrites.test.ts](../../../packages/tooling/tool/cli/test/AuthTableWrites.test.ts) | The law that refuses a write to Better Auth's member tables outside the files it names. |
| [AccessApis.api.test.ts](../../../packages/access/domain/test/AccessApis.api.test.ts) | The whole `Access` layer is built in memory. |

## What stays, and what nobody saw

- The inventory's text for access-22 also had the audit trail's memory twin go. It stays, with the memory twins of
  `PeopleStore`, `GroupStore` and `MemberDirectory`. They answer reads in tests, and no write of a person goes through
  `PeopleStore` any more.
- The site's own three routes answer 503 for an organization that is not set up, where the model's answer is a 409 that
  names the reason. The People page offers none of the three there. A follow-up changes the answer.
- The People page was [seen on screen](https://github.com/beep-effect/inventory-import/pull/2554) with and without a
  set-up organization. The page when the set-up read fails was not, and neither was a held directory change without its
  Confirm.
