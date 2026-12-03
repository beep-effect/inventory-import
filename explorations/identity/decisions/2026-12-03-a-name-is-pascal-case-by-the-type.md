---
type: Decision
title: "a name is one PascalCase literal, held by the type"
date: 2026-12-03
state: answered
---

Raised by the proof round: the type review in `scratchpad/experiments/identity/review/types/`. The design's type
refused an empty name, a `/`, a space, a tab and a newline. The review got a carriage return, a no-break space,
U+2028, `.`, `#`, `:`, `~`, an emoji, a union of two names and a template with a `${string}` hole past it; each
breaks one of a log line, an OpenAPI component name, a JSON pointer or a metric label, or makes the type say two
names where the law reads one. All 1,033 names the old composer is given in owned source are an ASCII capital
followed by ASCII letters and digits. He was asked by dialog, with the recommended option first, and chose it.

- Question: how strict is the type of a name?
- Answer: "PascalCase, by the type (Recommended)". A name is one string literal matching `[A-Z][A-Za-z0-9]*`. The
  type refuses anything else where it is written, with its reason in the message ("identity: a name starts with a
  capital A to Z"), and refuses a union and a template with a hole before it reads the characters.
- Rationale: every name written today passes, and the one rule closes every character the review found, at the
  cursor. Measured cost: about 0.1 s more type-check for the repository's roughly 3,000 calls (2,000 calls went
  from about 0.05 s to about 0.13 s with every refusal type of the review). A dot is not allowed, since
  [a repeated name](2026-12-03-a-repeated-name-ends-with-its-declarations-name.md) is written with a prefix, not a
  namespace. Rejected: letters, digits and `_` in any case (less uniform, and nothing written today needs it);
  leaving the type as it was and the shape to the law (the law cannot read a name handed through a factory).
- Reverse: widen the one type `NameProblem`.
