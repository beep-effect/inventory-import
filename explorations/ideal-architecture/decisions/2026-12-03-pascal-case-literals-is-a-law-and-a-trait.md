---
type: Decision
title: "PascalCase members are held by a law, and by a trait for what a law cannot decide"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Law + trait"
  - "Trait only"
  - "Law only"
recommended: "Law + trait"
answer: "Law + trait"
---

Raised by [goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md). Benjamin asked for a trait; TR-1
of `docs/standards/traits.md` says a rule `bun run check` can refuse exactly is a law, never also a trait. He was asked
by dialog, with the recommended option first.

- Question: how is the rule enforced?
- Answer: "Law + trait (Recommended)". A law of `bun run check` refuses a member that is not PascalCase in a schema's
  literal call (`LiteralKit`, `S.Literals`, `S.Literal`, a `Tagged*` tag, `Data.TaggedEnum`), with an explicit mark
  for a third party's value. The trait `literals-are-pascal-case` judges what the law cannot: a plain TypeScript
  string-literal union, and whether a marked value really is a third party's. "I chose; the agent recommended the
  same."
- Rationale: the schema calls can be matched exactly, so a model is not paid to repeat that; the third-party
  judgement and plain unions cannot. This keeps TR-1: one home for each part of the rule. Rejected: "Trait only"
  (nothing fails CI) and "Law only" (plain unions left to review).
- Reverse: drop the law and let the trait judge the schema calls too.
