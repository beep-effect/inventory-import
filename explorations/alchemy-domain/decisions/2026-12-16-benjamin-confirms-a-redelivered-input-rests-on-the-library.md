---
type: Decision
title: "Benjamin confirms: a redelivered input rests on the library's guarantee, and no test fakes one"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Rest on the library"
  - "Fake a redelivery in a test"
recommended: "Rest on the library"
answer: "Rest on the library"
confirms:
  - "explorations/alchemy-domain/decisions/2026-12-15-a-redelivered-input-is-the-hosts-to-skip"
decides: goals/alchemy-domain-uptake#5
---

# Benjamin confirms: a redelivered input rests on the library's guarantee, and no test fakes one

## Question

The orchestrator chose on 2026-12-15, on Benjamin's behalf, how the import history's single append is checked when
[the same input is delivered twice](2026-12-15-a-redelivered-input-is-the-hosts-to-skip.md). On 2026-12-16 Benjamin
was shown that choice in a dialog and asked whether he confirms it: the check rests on the library's own guarantee,
and no test fakes a redelivery through the library's internals.

## Answer

Rest on the library. Benjamin chose it, as the agent recommended. The choice is his now.

## Rejected

A test that sets the library's internal input metadata by hand. It would prove the fake and break whenever that
internal shape changes.

## What it changes for the person

Nothing. An import's history still holds one line per confirm and per take-back.
