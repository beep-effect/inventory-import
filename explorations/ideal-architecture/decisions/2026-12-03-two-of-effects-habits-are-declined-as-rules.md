---
type: Decision
title: "two of Effect's habits are declined as rules: stated types on every export, and thin public files"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

Effect does two things the draft standard proposed not to take as rules. (a) Every public export states its type in
an annotation; nobody has measured it here, and public files import 611 names from `internal/`. (b) Public files are
thin over `internal/`, with the implementation inside; the scout saw "implementation in public" in 11 packages.

- Question: confirm that neither is a rule here?
- Answer: "Decline both (Recommended)". Neither becomes a rule or a check. The standard lists both under what we
  decline, with the reason.
- Rationale: (a) is Effect's means to PS-7, which is the rule that matters and now has its own check
  ([decision](2026-12-03-the-law-reads-exported-signatures-for-internal-types.md)); (b) is each package's own
  design. Rejected: "Decline (b), measure (a) first" and "Adopt annotations (a)" (unknown size, likely hundreds of
  exports).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), step 5.
- Reverse: have the law count exports with no stated type and bring the count back.
