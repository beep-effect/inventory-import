---
type: Decision
title: "yaml's option words take PascalCase"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Rename to PascalCase"
  - "Keep lowercase, marked"
recommended: "Rename to PascalCase"
answer: "Rename to PascalCase"
decides: goals/modeling-ports
---

# yaml's option words take PascalCase

## Question

The literal-case law wants every member of a LiteralKit in PascalCase unless its call carries a `literal-case:` mark
saying the spelling is a third party's. yaml's public words `QuoteStyle`, `RequoteMode` and the visitor's `leading`
and `trailing` are lowercase upstream. Are they yaml's own words, renamed, or a spelling kept and marked?

## Answer

"Rename to PascalCase". `QuoteStyle`, `RequoteMode` and the visitor's `leading` and `trailing` are words yaml owns,
not a spelling a file format or another tool fixes, so they follow the literal-case law like yaml's internal words.
A caller writes the PascalCase word where upstream's took the lowercase one.

- Rejected: "Keep lowercase, marked", since a `literal-case:` mark is for a third party's spelling and these are
  yaml's own.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: return the words to lowercase, each call with a `literal-case:` mark.
