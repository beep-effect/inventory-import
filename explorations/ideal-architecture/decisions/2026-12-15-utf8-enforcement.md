---
type: Decision
title: "Block duplicate UTF-8 measurements with a typed check"
date: 2026-12-15
state: answered
decides: goals/utf8-byte-size
chose: benjamin
asked: dialog
options:
  - "Block proven duplicate UTF-8 measurements in production via a typed repo check. Keep tests independent and review budget semantics manually"
  - "Use a syntax-only Oxlint rule for narrow obvious cases, accepting less coverage"
  - "Ship the migration and an advisory report only, with no blocking check"
recommended: "Block proven duplicate UTF-8 measurements in production via a typed repo check. Keep tests independent and review budget semantics manually"
answer: "Block proven duplicate UTF-8 measurements in production via a typed repo check. Keep tests independent and review budget semantics manually"
---

# Block duplicate UTF-8 measurements with a typed check

## Question

How should the repository enforce UTF-8 measurement?

## Answer

Block proven duplicate UTF-8 measurements in production via a typed repo check. Keep tests independent and review budget semantics manually.

## Reason

Oxlint custom rules lack type information in the installed version. A compiler-backed law can distinguish string measurements from binary inputs and unrelated receivers. Tests retain independent oracles. An advisory report would allow regressions.

## Reversal

Record a superseding decision and update the goal and its checks together.
