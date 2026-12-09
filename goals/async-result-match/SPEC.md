---
type: Goal
title: AsyncResult.match over guard chains
description: Add the match-async-results trait and migrate every chain of AsyncResult guards over two or more states to AsyncResult.match.
from: explorations/traits
status: active
---

# AsyncResult.match over guard chains

## Objective

Benjamin asked for this goal on 2026-12-09, pointing at the Consent screen
(`packages/access/web/src/Consent/Consent.screen.tsx`): a trait that prefers `AsyncResult.match` over `if` statements
and guards, and a migration of the codebase to it. He approved the
[trait and its scope](../../explorations/traits/decisions/2026-12-09-match-async-results-approved.md) by dialog: code
that picks between two or more states of one `AsyncResult` uses `AsyncResult.match` (or `matchWithError` /
`matchWithWaiting` where that split is the one the code makes). The [plan](PLAN.md) records progress and the
[audit](AUDIT.md) records every site.

## Non-goals

- A lone single-state test (`AsyncResult.isFailure(r) ? <Alert /> : null`, `disabled={r.waiting}`, a boolean such as
  `saving`) keeps its guard.
- Test files keep their guards and assertions.
- `scratchpad/`, `.repos/` and vendored code are out of scope.
- No change to what a screen shows, to an atom's value or to when a refresh or retry fires.

## Constraints

- Each migrated site keeps the branch a waiting result takes today. `matchWithWaiting` sends a waiting failure and a
  waiting success to `onWaiting`, and `match` hands each to its own handler with `waiting` set; choose by today's
  behaviour, never by length.
- Imports follow `docs/standards/effect-imports.md`; state stays in atoms (`docs/ui.md`).
- No local checks on any machine while Benjamin's compute rule of 2026-12-09 stands: hosted CI is the check.

## Acceptance

- [ ] The trait file is in `.agents/traits/`, listed in TR-3 of `docs/standards/traits.md`, linked from the
  Effect-first skill, and its approval recorded in `explorations/traits/decisions/`.
- [ ] [AUDIT.md](AUDIT.md) lists every `AsyncResult.isInitial` / `isFailure` / `isSuccess` call and `waiting` test in
  owned non-test source at the audit's base, each as migrated or kept, with the reason.
- [ ] Every site the audit marks as a chain over two or more states uses an `AsyncResult` matcher;
  `rg` over the kept list reproduces the audit's count.
- [ ] `check_traits` with `match-async-results` over the changed files reports no confirmed finding.
- [ ] The pull request's hosted CI is green, and the screens touched were seen on the pull request's preview or the
  hand-back says "not seen on screen".

## Decisions

- [The trait is approved, for two or more states](../../explorations/traits/decisions/2026-12-09-match-async-results-approved.md)
- [A trait is saved by dialog](../../explorations/traits/decisions/2026-12-03-a-trait-is-saved-by-dialog.md)
- [Match with the owning union](../../explorations/traits/decisions/2026-12-03-match-with-the-owning-union-approved.md)
