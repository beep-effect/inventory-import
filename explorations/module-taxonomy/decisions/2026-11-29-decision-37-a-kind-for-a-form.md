---
type: Decision
title: "decision 37, a kind for a form"
date: 2026-11-29
state: answered
---

Raised by the forms goal: a form's definition was decided as one file, `<Name>.form.ts`, and the registry has no such
ending, so `block-files` would refuse it in a context's web package. Asked by dialog, the recommended option first. He
chose the recommended option.

- Question: what is the file that defines one form?
- Answer: "A new kind, `form` (Recommended)": one record in `Kinds.schema.ts`. `form` declares one form (the schema
  of its fields, the rules across them, its submit), is held by `web`, and is imported by a screen (`web`, `app`).
- Rationale: one file is one form, so a form is found by its name and its parity test stands beside it. Rejected:
  "Split across existing kinds" (the schema in `.state.ts`, the definition in `.atoms.ts`: a form in two files that
  hold other things); "Inside `.atoms.ts` whole" (schemas in a file whose kind says atoms).
- Lands with: step 2 of [goals/forms](../../../goals/forms/PLAN.md), with the package it is written for.
- Reverse: remove the record and move each form's file into its screen's `.atoms.ts`.
