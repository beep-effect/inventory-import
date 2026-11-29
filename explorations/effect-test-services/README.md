---
type: Exploration
title: Effect's test services
description: Where this repository's tests and code should use effect/testing/TestClock, TestConsole and TestSchema, as an inventory of places, and what is done about them.
status: active
stage: research
next: Benjamin answers the first round of decisions on the inventory
goals: []
---

# Effect's test services

Benjamin's request is in [CAPTURE.md](CAPTURE.md). What the three modules do, as installed (effect 4.1.7), and the
patterns that signal a place to use them is [research/01-the-three-modules.md](research/01-the-three-modules.md).
The inventories are one report a module: [02](research/02-testclock-inventory.md) (TestClock),
[03](research/03-testconsole-inventory.md) (TestConsole) and [04](research/04-testschema-inventory.md) (TestSchema).

## Trail

- 2026-11-29: captured; the three modules read from the Effect reference checkout (`ddc5b589c6`) and compared with
  the installed 4.1.7; the repository swept for places to use each, against `main` at `0729900d`.
