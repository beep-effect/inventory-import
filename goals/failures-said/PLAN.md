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
| 3 | The reader worker, `worker.onerror`, the Worker's entry and the CLI's root record their crashes; `S.Defect({ includeStack: true })` between our own ends; a missing code chunk and a moved file are typed failures with their words and a Reload button | 1 | doing |
| 4 | Each 4xx error class declares its reporting, by a law; `NotSentElsewhere` a typed refusal; `NotSignedIn` gains a cause and its second sentence; `Effect.die` takes an `Invariant` error, by a law | a probe that the declaration type-checks on an `S.TaggedError` | todo |
| 5 | The defect sentence gains its reference, the trace id; the browser reports defects through `/api/otlp` when telemetry is on; Warn and Error lines in every stage's browser console, with no failure object; no global `Effect.run*` in browser code, by a law | 1 | todo |
| 6 | A failed Confirm or take-back leaves an Activity entry | nothing | todo |
| 7 | `errors.md` and the reference read against the code as built; the "In this repository" section on rules 8, 26 and 36 | 1 to 6 | todo |

## Acceptance

- [x] Cancel on an upload and leaving a page mid-request show no error words and write no error log line (seen on
      screen and in the dev server's log).
- [ ] A defect forced in a handler and one forced in the browser both read the "on our side" sentence with a
      reference, and that reference finds the log line (seen on screen).
- [x] `rg 'Cause\.squash' apps packages --glob '!**/test/**'` prints no call (the law has no ledger; one comment names it), and
      `bun run check` fails on a new one with the line to write.
- [x] With browser storage refused, the Upload step says the file would need choosing again after a refresh (seen
      on screen, from a real import).
- [x] A reader-worker crash, a layer that fails to build and a CLI failure each print one `Cause.pretty` record with
      a stack; no HTTP response body holds a stack (a test sends the bad request).
- [ ] A 403 and a 409 each write one log line with no stack; `bun run check` fails on a 4xx error class that does
      not declare its reporting.
- [ ] `rg 'Effect\.die\("' apps packages` prints nothing.
- [ ] A dynamic import that rejects reads "A newer version is out. Reload to carry on" with a Reload button, and
      the page does not reload by itself (seen on screen).
- [ ] A Confirm that dies leaves the Activity entry "Import failed, nothing was written", and the stored items are unchanged
      (a test, and seen on the Activity page).
- [ ] The skill reference exists, `SKILL.md`'s copied text is unchanged but for the new section, and
      `bun run docs:check` passes.

## Decisions

All in [the packet's decisions](../../explorations/observability/decisions/), one file each.
