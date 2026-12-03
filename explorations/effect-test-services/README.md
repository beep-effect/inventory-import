---
type: Exploration
title: Effect's test services
description: Where this repository's tests and code should use effect/testing/TestClock, TestConsole and TestSchema, as an inventory of places, and what is done about them.
status: graduated
stage: graduated
next: nothing; the goal `test-services` is built from its PLAN, pull request 1 first
---

# Effect's test services

Benjamin's request is in [CAPTURE.md](CAPTURE.md). What the three modules do, as installed (effect 4.1.7), and the
patterns that signal a place to use them is [research/01-the-three-modules.md](research/01-the-three-modules.md).
The inventories are one report a module: [02](research/02-testclock-inventory.md) (TestClock),
[03](research/03-testconsole-inventory.md) (TestConsole) and [04](research/04-testschema-inventory.md) (TestSchema).
The decisions are one file each in [decisions/](decisions/), none open; the brief is [BRIEF.md](BRIEF.md). Graduated
to the goal [test-services](../../goals/test-services/SPEC.md).

## Trail

- 2026-11-29: captured; the three modules read from the Effect reference checkout (`ddc5b589c6`) and compared with
  the installed 4.1.7; the repository swept for places to use each, against `main` at `0729900d`.
- 2026-11-29: eleven decisions answered in three rounds; the brief signed and graduated to the goal `test-services`.
- 2026-11-29: seven checkers re-read the briefing, the inventories and the goal against the code and found 76
  errors (wrong lines, a row in the wrong class, a round trip that fails by design, a ledger that could not reach
  zero). All applied; two needed Benjamin and are decisions (the law's named exceptions; three commands left out).
  The inventory is now 31 places for TestClock, 17 for TestConsole and 39 for TestSchema.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/effect-test-services`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/effect-test-services[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
