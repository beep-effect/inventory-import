---
type: Research
title: "The five traits as approved, and their result on the trial files"
description: "The exact text of the five trait files Benjamin approved on 2026-12-03, three as first written and two reworded, with what perplexity/pplx-decider-v1.2 found with them on the 24 trial files."
from: explorations/traits
---

# The five traits

These are the files the goal `traits` writes to `.agents/traits/`, byte for byte. Three are as first approved
(`decisions/2026-12-03-six-trial-traits-approved.md`); `behaviour-sits-on-its-schema` and
`schema-carries-the-invariant` are the reworded ones (`decisions/2026-12-03-rungs-one-and-five-reworded.md`). Rung 2
is not a trait (`decisions/2026-12-03-rung-two-is-not-a-trait.md`).

`subject` and `purpose` are quoted because a colon in an unquoted value stops the file from parsing.

## Their result

`perplexity/pplx-decider-v1.2`, the 24 trial files of [research 02](02-traits-trial.md), run twice:

- both runs identical, finding for finding;
- 32 violation findings: 30 true, 1 wrong, 1 arguable, each judged in [research 03](03-why-the-trial-missed.md)'s
  two rounds (none was new);
- 9 of the 10 known breaking files found. The miss is file 03, the label two readers did not share;
- 2 inconclusive.

| Trait | Crispen rung | Findings | True / wrong / arguable |
| --- | --- | --- | --- |
| `schema-carries-the-invariant` | 1 | 1 | 1 / 0 / 0 |
| `absence-is-an-option-in-the-schema` | 3 | 5 | 5 / 0 / 0 |
| `defaults-live-in-the-schema` | 4 | 4 | 3 / 0 / 1 |
| `behaviour-sits-on-its-schema` | 5 | 18 | 17 / 1 / 0 |
| `one-union-per-question` | 7 | 4 | 4 / 0 / 0 |

## `schema-carries-the-invariant.md`

````markdown
---
name: schema-carries-the-invariant
subject: "A rule about a decoded value's own fields that code tests again after the value was decoded."
requirement: >-
  A rule that is always true of a value is declared in its schema (a check, a brand, or a tagged union whose members declare only their own fields). Code that holds the decoded value does not test that rule again with an `if`, a guard function, a filter, or a function that returns a problem message.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a rule that needs data from outside the value (a stored record, the clock, another row). Not escaping, sanitising or injection guards at a trust boundary: those stay explicit. Not reading a raw value where it enters and classifying it (a blank setting treated as absent) before any schema value exists. Not a rule that is only described in a comment or an annotation, with no code testing it.
purpose: "A rule stated once in the schema holds everywhere the value goes, and business logic reads as intent."
---
A breach: `ItemEdit` is a schema, and its rules are tested by hand on the decoded value.

```ts
export const editProblem = (edit: ItemEdit): string | null => {
  if (Str.trim(edit.name) === "") return "Name is empty."
  return edit.discontinuedOn !== null && edit.isActive ? "A discontinued item is not active." : null
}
```

Kept: the schema refuses both, so no such function exists.

```ts
export const ItemEdit = S.Struct({ name: S.Trim.check(S.isNonEmpty()), state: ItemState })
```
````

## `absence-is-an-option-in-the-schema.md`

````markdown
---
name: absence-is-an-option-in-the-schema
subject: "A field that can be missing, null or undefined, and the code that reads it."
requirement: >-
  The schema decodes the absence to an `Option`, and the code reads it with `Option` functions. Code does not carry `| null` or `| undefined` on a decoded field or test it with `== null`, `??`, `?.` or a truthiness check.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not the encoded side of a schema, and not the place a third-party value first enters and is converted.
purpose: "Absence is handled once, at decode, and cannot be forgotten later."
---
````

## `defaults-live-in-the-schema.md`

````markdown
---
name: defaults-live-in-the-schema
subject: "A constant default for a field of schema-described data."
requirement: >-
  The default is declared on the schema field (a decoding or constructor default), not applied by spreading a `*Defaults` object, by `?? constant`, or by a helper that fills in missing fields.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a default that depends on the request, the person or the time.
purpose: "Every reader of the value gets the same default, and the schema shows it."
---
````

## `behaviour-sits-on-its-schema.md`

````markdown
---
name: behaviour-sits-on-its-schema
subject: "A pure function whose one subject is a value of a schema defined in this repository: a decoder, a guard, a derived value."
requirement: >-
  It is a static on that schema's const or class (`Picture.largest(picture)`), not a free function (`largestOf(picture)`), when it needs only what the schema's file already imports. A free function breaks this wherever it lives: in a business-logic file, or exported beside the schema in the schema's own file.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a function of two or more schema subjects, one that would add an import to the schema's file, or one that runs an effect or needs a service. Not a name that only re-exports the static (`export const largest = Picture.largest`).
purpose: "Behaviour is found where the data is defined, and the helper wall at the top of a module goes."
---
````

## `one-union-per-question.md`

````markdown
---
name: one-union-per-question
subject: "Branching on the state of a value."
requirement: >-
  State that code branches on is one tagged union for each question, nested where the first answer decides the second, and walked with one exhaustive match for each union. It is not two booleans read together, a joined tag such as `"video-locked"`, or a chain of `a.kind === x && a.status === y`.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a single boolean with one reader. Not a union whose variants need different behaviour: an arm for each is correct.
purpose: "No state the type allows and the program cannot mean, and a new case that fails to compile until it is handled."
---
````
