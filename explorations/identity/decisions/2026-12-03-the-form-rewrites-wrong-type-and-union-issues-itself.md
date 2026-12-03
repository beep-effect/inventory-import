---
type: Decision
title: "the form package rewrites a wrong-type issue and a union's no-match issue itself, before Effect's formatter"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Form-local adapter"
  - "Hook in Effect, upstream"
  - "Plain fields only for now"
recommended: "Form-local adapter"
answer: "Form-local adapter"
---

Raised by step 2 of [goals/identity](../../../goals/identity/SPEC.md), while building
[a form field's wrong-type message falls back to the underlying type](2026-12-03-a-form-message-falls-back-to-the-underlying-type.md).
Effect 4.2.0's Standard Schema formatter gives a hook for a leaf (a text, a number, one literal), and a union with
no matching member takes another path that asks for the expected type directly, past every hook: a named union
given `"x"` says `Expected @inventory/form/Name` where an unnamed one says `Expected "open" | "closed"`. A fix
through the leaf hook alone would pass the goal's test and leave the identifier on a choice list, the likeliest
named field of a real form. He was asked by dialog, with the recommended option first, and chose it.

- Question: how does the form cover a named union that matches nothing?
- Answer: "Form-local adapter (Recommended)". The form package rewrites the two kinds of issue, a wrong type and a
  union with no match, before Effect's formatter runs, so each reads as its schema without the identifier would.
  A message a schema, a filter or a rule writes itself is kept. The form owns the traversal's tests: nesting, paths
  and which message wins.
- Rationale: both cases are covered in this step, in the package that shows the message. Rejected: "Hook in
  Effect, upstream" (nothing form-local to keep, but the union case stays open until a release with the hook is
  installed) and "Plain fields only for now" (the smallest change, and it leaves the identifier on a choice list).
- Reverse: when Effect's formatter gains a hook at its expected-type lookup, the adapter goes and the form passes
  that hook instead; its tests stay.
- Lands with: step 2 of [goals/identity](../../../goals/identity/PLAN.md).
