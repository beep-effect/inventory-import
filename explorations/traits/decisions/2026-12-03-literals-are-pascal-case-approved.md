---
type: Decision
title: "The trait literals-are-pascal-case is approved"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Approve as drafted"
  - "Approve, narrower scope"
recommended: "Approve as drafted"
answer: "Approve as drafted"
---

Raised by Benjamin, who asked for a trait and documentation of his preference for PascalCase members
([goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md)). The five fields were shown to him in full
and he was asked by dialog (TR-5), with the recommended option first.

- Question: approve the drafted trait `literals-are-pascal-case`?
- Answer: "Approve as drafted (Recommended)". The trait's file is `.agents/traits/literals-are-pascal-case.md`. "I
  chose; the agent recommended the same."
- Rationale: the part of the rule a law cannot decide (a plain TypeScript union; whether a value is a third party's)
  needs a judgement. The exact part is a law
  ([decision](../../ideal-architecture/decisions/2026-12-03-pascal-case-literals-is-a-law-and-a-trait.md)).
  Rejected: "Approve, narrower scope" (schema literals only).
- Later the same day: his three answers on names, documents and addresses added their exceptions to the
  applicability, in the words of those decisions; the rule itself is as approved.
- Pass bar: held to TR-5's bar before it is trusted; the goal's plan records the run.
- Reverse: delete the trait's file and its TR-3 row.
