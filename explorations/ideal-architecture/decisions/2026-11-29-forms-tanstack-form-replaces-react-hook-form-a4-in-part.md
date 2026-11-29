---
type: Decision
title: "forms: TanStack Form replaces react-hook-form (A4, in part)"
date: 2026-11-29
state: answered
---

A4 kept react-hook-form. Nothing outside the kit imports its `form.tsx`, and no screen uses a form library: the five
real forms hold their boxes in atoms and read them with rules written by hand. I asked for TanStack Form, joined to
Effect by one layer, tried first in `scratchpad/experiments/effect-tanstack-react-form`. Four questions. I chose; the
agent recommended the same each time.

- Who owns a form's state? Options: "React owns, atoms bridge (Recommended)"; "An atom owns the FormApi"; "Try both,
  compare"; "Plain useForm, no bridge". Answer: TanStack's `createFormHook` owns it; the submit runs as an `Atom.fn`
  and a readable atom mirrors the form's store. `@tanstack/store` stays refused everywhere but the integration module,
  which is named as the one exception when the layer leaves the scratchpad.
- Which version? Options: "v1 stable (Recommended)"; "v2 alpha"; "v1 now, probe v2 too". Answer: 1.33.6. The layer
  decodes once more at submit, in one place.
- Which screens move? Options: "The 5 real forms (Recommended)"; "Real forms + single-input actions"; "Everything with
  validation". Answer: sign-in and sign-up, Add person, the item editor, the Dimensions and Vendors popovers. A one-box
  action, an edit in a cell and a search box stay on atoms.
- What is the experiment proved on? Options: "Item editor shape, on screen (Recommended)"; "Add person, on screen";
  "Types and tests only". Answer: a copy of the item editor's eleven fields, seen on screen.

TanStack Table and TanStack Virtual stay, as A4 says. Reverse: drop the experiment; the forms stay as they are.
