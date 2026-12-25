---
type: History
title: "The schema ownership hint left to CI"
description: "Four hours of hook version fcd63ba1d1, the calls that built a TypeScript program against those that did not, and what was removed before the measured weeks."
---

# The schema ownership hint left to CI

After an edit that passed, the edit hook could say that a call such as `S.decodeEffect(Wire)` belongs on the class, as
`Wire.decodeEffect`. To know who owns the schema it built a TypeScript program. The
[December 24 reading](2026-12-24-hook-cost-and-late-shares.md) named that hint as the likely main cost of the hook, and
the hook then built one program for a patch where it had built one for each file.

## The reading

The edit record (`beep/edit-hook.ndjson` in the git common dir) holds 461 calls of version `fcd63ba1d1` from 02:39Z to
06:59Z on December 25.

| Calls | Count | Time p95 | Memory p95 | Over 1 GiB |
| --- | ---: | ---: | ---: | ---: |
| All | 461 | **6,173 ms** | **1,611 MiB** | 30 |
| Built a program for the hint | 75 | 11,169 ms | 2,522 MiB | 30 |
| Built none | 386 | 3,192 ms | 333 MiB | 0 |
| Limit | | 5,000 ms | 1,024 MiB | |

This is four hours on a loaded machine, not a week. Removing the hint is expected to bring all calls to about the third
row, 3,192 ms and 333 MiB. That is not proven, and the measured weeks have to show it. Files that got the hint may also
be slower for other reasons. The shared type checker was down from 03:29:51Z, and 366 of the 461 calls came after that.
Their times hold no answer from it, so the measured weeks can read slower for that reason alone.

## What changed

Benjamin chose to [leave the hint to CI](../../../explorations/check-selection/decisions/2026-12-25-leave-the-schema-ownership-hint-to-ci.md).

- `hook edit` and `hook idioms` no longer give the hint, and `hook edit` builds no TypeScript program of its own.
- The law `schema-operations` still refuses the mistake in CI. The hint came from the same reader with the same
  messages, and it looked at fewer calls than the law does.
- The refusals, the fixes, the shared type checker's reply and the hints that read one file's text all stay.
- New lines of the edit record leave out `programBuilt` and `ms.advice`. Older lines keep them, and
  `bun run beep check pressure` still reports them.
- The hook's version is now the digest of 11 files. The law's two files left the list, because the hook no longer runs
  them. The version of this change is `e0cba2a014`.

## The measured weeks

Both weeks measure version `e0cba2a014`. Week A runs from 2026-12-26T00:00Z to 2027-01-02T00:00Z and week B to
2027-01-09T00:00Z. Until week B ends no pull request may change the 11 files behind that version (`hookDigestOf` in
[EditOnce.task.ts](../../../packages/tooling/tool/cli/src/commands/Hook/EditOnce.task.ts)).

**The shared type checker is restarted every four hours through both weeks.** It was killed at its 2 GiB limit at
2026-12-25T03:29:51Z and was down until 07:23:59Z. It fills that limit in 6 to 9 hours of use, so a user timer on
DankStation (`inventory-type-check-restart.timer`) restarts it at 00, 04, 08, 12, 16 and 20 UTC. The limit and the
server's code are unchanged. Each restart changes the server's id in the edit record and leaves edits a few seconds
without type feedback.

The hint can come back with a faster edit check once the measured weeks are over.
