---
type: History
title: Excel calendar serials
description: Separate the clock carry, Gregorian date validation and Excel's two special dates while preserving the public calendar conversions.
---

# Excel calendar serials

The [workspace Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)
put `serialOf` at 14 cyclomatic and 14 cognitive, and `partsOf` at 9 for both. This batch starts from `96a00c8d0`.

The public calendar must read and write January day zero and the fictional 29 February 1900 in the 1900 system.
The 1904 system starts on 1 January 1904. A real date must survive conversion to a Gregorian day number and back
before its serial can be written. A fraction rounded to midnight carries into the next serial day before that day
is interpreted in either system.

The test-only commit `913d315a3` exercises these boundaries through `XlsxCalendar`. The existing suite also checks
ordinary round trips, formatted sheet dates and numeric output against its oracle. Compare identical tests on both
revisions and collect coverage for the calendar arithmetic itself.
