---
type: History
title: "Pull request 4, the app and the rest, and the retries out"
description: The clock rows merged in pull request 363 and the last step that closes the waits ledger and removes test retries.
from: goals/test-services
---

# The app and the rest, 2026-11-30

Pull request #363 merged the clock rows. This pull request is the last step of row 4 in [PLAN.md](../PLAN.md).
The row ids are from [research 02](../../../explorations/effect-test-services/research/02-testclock-inventory.md).

- TC-1. The silent-collector test in `Telemetry.test.ts` moves `TestClock` to one millisecond short of the
  ten-second deadline, then to the deadline, where the request returns a quiet 204.
- TC-2. `Telemetry.slow.test.ts` moves through the exporter's delays and checks that a refused collector is tried
  again after the 30-second cooldown.
- TC-3. `Vitest.test.ts` waits for the real stand-in to print and publish its process ids, then moves the test
  clock two seconds. The run stops its process and its descendant and keeps what they printed.
- TC-8. `Freshness.atoms.test.ts` uses the library's faked clock for the registry sweep and `Atom.swr` freshness.
  The stand-in server answers on `TestClock`.
- TC-14. The inventory app's root, session and workspace tests share a clock through the root registry fixture.
- TC-15. The in-process usage host reads the test clock. `InProcess.test.ts` spends forty calls and takes the
  next one at midnight UTC.
- TC-17. `RequestTelemetry.test.ts` holds the two seconds for open spans and the four more seconds for a silent
  exporter after the answer.
- TC-18. `AiCheck.test.ts` gives its stand-in model 1,200 ms and checks the reported milliseconds.
- TC-19. `Telemetry.test.ts` holds the elapsed millisecond reading in the request duration histogram.
- TC-20. `NewestFirst.slow.test.ts` checks that D1 lists the later role change and the later draft first, with
  their own timestamps.
- TC-21. `AbandonedUploads.test.ts` checks the memory store on both sides of the one-hour cutoff.
- D-14. The plan moves the year used by `Dates.ts` onto the caller's clock. `Dates.test.ts` moves off vi's
  fake `Date`: the formatter is pure now, and the test passes it fixed times.
- `PrSession.test.ts`. Benjamin chose to wait for the stand-in's start signal and then advance `TestClock`:
  to one millisecond under the budget, where detection still waits, and over it.
  The waits law ends with an empty exceptions list. [The decision](../../../explorations/effect-test-services/decisions/2026-11-30-the-law-ends-with-no-exception.md)
  records why the real process wait and the faked library clocks stay.
- `OutcomeRows.property.test.ts` measures the budget in processor time.
- The retries are out. The inventory app, catalog web and client fast suites use Vitest's default of one try.
  Turbo and new package shells take their test limits from `vitest.shared.ts`. The dedicated reporter test went
  with the reporter it exercised.
