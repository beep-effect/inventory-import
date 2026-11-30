---
type: Plan
title: "failures-said, plan"
description: The seven steps of the failures-said goal, a pull request each, and their status.
from: explorations/observability
---

# Plan

[SPEC](SPEC.md) holds the objective; the [brief](../../explorations/observability/BRIEF.md) holds the sketch. Status
is `todo`, `doing` or `done`, and nothing else is written in that cell.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | `sayCause` in `packages/client`; the 20 `Cause.squash` sites moved to it; laws against `Cause.squash` feeding words and `String(cause)`; the reference file begun | nothing | done |
| 2 | `FileNotKept` said in the Upload step and logged at Warn; every `Effect.ignore` and `.catch(() => {})` names a log level, by a law | nothing | done |
| 3 | The reader worker, `worker.onerror`, the Worker's entry and the CLI's root record their crashes; `S.Defect({ includeStack: true })` between our own ends; a missing code chunk and a moved file are typed failures with their words and a Reload button | 1 | done |
| 4 | Each 4xx error class declares its reporting, by a law; `NotSentElsewhere` a typed refusal; `NotSignedIn` gains a cause and its second sentence; `Effect.die` takes an `Invariant` error, by a law | a probe that the declaration type-checks on an `S.TaggedError` | done |
| 5 | The defect sentence gains its reference, the trace id; the browser reports defects through `/api/otlp` when telemetry is on; Warn and Error lines in every stage's browser console, with no failure object; no global `Effect.run*` in browser code, by a law | 1 | done |
| 6 | A failed Confirm or take-back leaves an Activity entry | nothing | done |
| 7 | `errors.md` and the reference read against the code as built; the "In this repository" section on rules 8, 26 and 36 | 1 to 6 | done |

## Acceptance

- [x] Cancel on an upload and leaving a page mid-request show no error words and write no error log line (seen on
      screen and in the dev server's log).
- [x] A defect forced in a handler and one forced in the browser both read the "on our side" sentence with a
      reference, and that reference finds the log line (seen on screen).
- [x] `rg 'Cause\.squash' apps packages --glob '!**/test/**'` prints no call (the law has no ledger; one comment names it), and
      `bun run check` fails on a new one with the line to write.
- [x] With browser storage refused, the Upload step says the file would need choosing again after a refresh (seen
      on screen, from a real import).
- [x] A reader-worker crash, a layer that fails to build and a CLI failure each print one `Cause.pretty` record with
      a stack; no HTTP response body holds a stack (a test sends the bad request).
- [x] A 403 and a 409 each write one log line with no stack; `bun run check` fails on a 4xx error class that does
      not declare its reporting.
- [x] `rg 'Effect\.die\("' apps packages` prints nothing.
- [x] A dynamic import that rejects reads "A newer version is out. Reload to carry on" with a Reload button, and
      the page does not reload by itself (seen on screen).
- [x] A Confirm that dies leaves the Activity entry "Import failed, nothing was written", and the stored items are unchanged
      (a test, and seen on the Activity page).
- [x] The skill reference exists, `SKILL.md`'s copied text is unchanged but for the new section, and
      `bun run docs:check` passes.

## Decisions

All in [the packet's decisions](../../explorations/observability/decisions/), one file each.

## Closing note

Closed 2026-11-29. The seven steps merged as #244, #251, #265 and #268, with two follow-ups: #285 (the upload names
its page's member) and #286 (a stale page says so and reloads on a press).

**What changed.** A failure on our side reads its sentence with a reference on its own line, and that reference
finds the log line. An interrupt says nothing and logs nothing. A 4xx is one line without a stack. A defect in the
browser opens its own trace. `Cause.squash`, `Effect.die("...")` and an effect run outside the page's runtime are
each refused by a law. The rules are in `docs/standards/errors.md`, and the skill's reference is
`observability-here.md`.

**What was learned.**

- A law that lands while other pull requests are in review turns main red on their merge (`runs:check` met
  `Early.browser.ts`; `fn-return:check` met nine catalog tests). Run the new law over every open branch before it
  merges.
- A test that asserts a console line holds the old behaviour in place: #270's test of a logged line was written
  against what step 5 removed.
- The full check under a load average near 160 times out tests that start the CLI binary (30 s each); the same
  tests pass alone in under a minute.

**Found and left, each in its pull request's body.** A write that answers 500 is sent three times (`writeRetry`).
The dialog's alert keeps its "Not added" title over the "on our side" sentence. The server logs a defect twice.
`RequestMetrics` does not count a defect's 500. Surfaces that take one string show no reference. The stale-page
alert covers the breadcrumb's last word. The DELETE sent on `pagehide` names no member.
