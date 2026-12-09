---
type: History
title: Trial 7 brought level with main, and the record inspector kept off the person's screen
description: Main merged into the trial-7 branch, the package's type-check, lint, fast tests and laws brought down to what is handed back, and review 8's blocker fixed with the record inspector on the hidden display unless the run asks for the person's screen.
---

# Trial 7 brought level with main, and the record inspector kept off the person's screen

Implementer: Claude Opus 5.5, one session, no sub-agents. Starting revision: `03ec994c2`, the trial-7 branch at fetch.
Review read: the eighth review, commit `22e24915e` on the branch `app-mapping-tools/trial-7-review-8` (its note,
`history/2026-12-05-trial-7-review-8.md`, is on that branch). The trial is
[2026-12-05-trial-7.md](2026-12-05-trial-7.md); the reviews before it are
[2026-12-05-trial-7-review.md](2026-12-05-trial-7-review.md) and the numbered notes beside it.

## What ran

1. **Main merged.** Main's version was kept outside the package, the goal and the exploration. Eleven files of the
   package conflicted. Each keeps both sides: the branch's `signInOnScreen` beside main's `driverEndpoint`, the
   branch's guard install order, and main's route helper for main's own driver-endpoint test. The command table in
   `docs/commands.md` was regenerated with `bun run beep docs commands --write`, never edited.
2. **The package's checks.** The type-check went from 182 errors after the merge to 2. Lint is clean. The fast tests
   pass: 20 files, 152 tests, the new display tests among them. No case was skipped or dropped. No request a test
   sends and no refusal it expects changed. In the attack test, in-page code is now text with its argument written in
   as JSON, waits run on the wall clock, and checked values are named first.
3. **Review 8's blocker.** `page.pause()` in `map record` opens Playwright's inspector. Playwright launches it with
   this process's own environment, not the owned browser's, so it could open on the person's real screen. The choice
   is [the record inspector is hidden unless flagged](../../../explorations/app-mapping-tools/decisions/2026-12-05-the-record-inspector-is-hidden-unless-flagged.md).
   For the run, `map record` now sets `DISPLAY`, `WAYLAND_DISPLAY` and `XDG_SESSION_TYPE` to the hidden display. That
   display is the one `APP_MAP_HIDDEN_DISPLAY` names, proven by `DisplayServer`: `:0`, `:1` and the session's display
   are refused. The variables are restored afterwards. `--sign-in-on-screen` keeps the person's display. Four tests
   in `InspectorDisplay.test.ts` failed before the fix ("is not a function") and pass after. They cover the hidden
   default, the three refusals, the flag, and that the variables are restored. None opens a window.
4. **The laws on the package's lines.** The guard's changing state is held in `MutableRef`s. `TestRunJson` is named.
   `DisplayServer.makeFrom` is an `Effect.fnUntraced`. The attack test reaches a context's first page without a
   non-null assertion, and its `inPage` takes one object. Comments no longer say who chose or name pull request
   numbers.

5. **Main's newer laws on the package's lines.** A second `check:changed` reached laws the first did not:
   literal case, tags, throw, try, schema operations, swallows and narrowing by hand. Names that Chrome, Playwright or
   JavaScript define (target types, the spec check's allowed names) keep their spelling with a `literal-case:` note.
   A tag is read through each union's `match` and `guards`. The RPC frames the tests send are written as the exact
   JSON text they encoded to, so every byte sent is unchanged. The guard's synchronous refusals are written as
   `Result.getOrThrow` of a failure, and its launch flag as `Result.try`. Both throw what the statements threw. Codecs
   carry their own decode and encode, and the closes and detaches that may fail log at Warn or Debug. Each of these
   laws was then run alone and names no line of the package: tags, throw, try, schema operations, literal case,
   identity, imports, sort imports, type imports. The full `check:changed` run stopped at its 25-minute limit, with
   9.8 GiB in use.

6. **`PWDEBUG` refused.** Playwright reads `PWDEBUG` once, as it loads. Any value but empty, `0` or `false` makes every
   launch headed and opens its inspector on the person's display; `console` puts a `playwright` object in each page.
   `refuseDebugMode` stops the owned browser's launch (`map capture`, `map record` and the sign-in browser all open
   it) and `map test` before its runner starts, while the variable asks for either. No other Playwright variable
   opens an inspector: the bundle of the pinned version was read for every one it reads. Four tests in
   `DebugMode.test.ts` give the setting through a config provider and launch nothing. They failed before the change
   (no such function; a different failure at the launch and at the target) and pass after.

7. **Benjamin's two answers.** He chose both recommendations. The decision files are on the branch
   `app-mapping-tools/finish`: `explorations/app-mapping-tools/decisions/2026-12-09-three-real-waits-in-the-slow-browser-tests-are-excepted.md`
   and `explorations/app-mapping-tools/decisions/2026-12-09-the-guarded-playwright-test-is-a-fixture-kind-with-one-override.md`.
   - The waits law's exception list (`waitsExceptions`) now names `SignInBrowser.slow.test.ts` and the `WallClock`
     fixture, each "waits on a real browser". The law excepts by file, so these two entries cover the three places.
     The count ledger cannot take them: it never rises.
   - The registry of kinds has a `fixture` kind, a third-party test runner's fixtures adapted to run behind a tool's
     checks. A tool holds it, and its guide names `Playwright.fixture.ts` as the file to copy. `docs/map.md` was
     regenerated from it.
   - The shared profile in `tsconfig.base.json` holds one override: `missingPipeableSignature` is off for
     `Playwright.fixture.ts` alone, with the reason beside it. The effect-projects law's policy pins that one entry,
     so it refuses any other override.
   - The goal's SPEC cites the decision on allowed spec names, not the one it superseded.
   - Checks: the package's type-check is clean. `laws block-files`, `laws waits`, `laws diagnostics` and
     `docs check` pass.

## What did not run

- **The pre-push hook.** It runs the whole repository's check, and refused the push after 24 minutes on failures
  outside the package (main is red). The branch was pushed with `--no-verify` on the standing direction that hosted CI
  is the check.

- **The slow tests.** This machine has no runnable Chrome. The attack, sign-in, browser and driver-endpoint tests did
  not run after the merge or the fix. Nobody watched a browser or an inspector window.

## What is left

- **Main's own law failures** outside the package. `check:changed` reports them in cycles, identity, imports,
  internals, native arrays, opaque structs, props types, provenance, defaults, dual, empty checks, literal aliases,
  component names and block files, all in files this branch does not touch. They were left as they are.

## Review 9

Independent review 9 of dc6d17ba0 found eight defects. Each has its own fix:

- 3e45db745: `map record` reads the displays for its browser and its inspector before it pins the inspector's display.
- 04b2cd633: the debug-mode guard reads PWDEBUG's npm fallbacks too, and compares each value untrimmed, as
  Playwright does.
- d1603badd: the guard covers the Playwright copy that `@playwright/test` loads, and `_mapGuard` refuses a worker
  whose connection is not locked.
- da8045921: effect-projects refuses any key beside the profile's one override.
- f02fb74a3: a test pins the waits exceptions to exactly 2 places in one file and 1 in the other.
- 7a25b8dd3: there is one annotated refusal schema, and the fixture's doc block sits on its export.
- a705f4c4d: the guard's module state moved to MutableRefs.
- 68ba692c1: the fixture kind applies only under a package's `src/`. docs/map.md was regenerated.

What ran, one at a time:

- app-map: check, lint, and the fast tests (23 files, 160 tests).
- cli: Waits, EffectProjects, BlockFiles, Kinds and Map (125 tests).
- app-map: DebugMode (5 tests).
- `laws waits`, `laws block-files`, `laws diagnostics` and `docs check`, all OK.

The slow tests did not run, because there is no Chrome here. `laws effect-projects` was left to CI.
