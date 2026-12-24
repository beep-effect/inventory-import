---
type: Note
title: "For the authors of @alchemy.run/domain: let the prover read a struct's constructor defaults"
description: The text of a report for upstream with the repository's fifth patch, to the prover. What the prover reads of State.make today, which defaults the patch makes it read, which it refuses by name, and how the patch was tested.
tags: [tooling, dependencies, patches, verify]
---

# For the authors of `@alchemy.run/domain`: let the prover read a struct's constructor defaults

An issue for this is open upstream since 2026-11-29: https://github.com/alchemy-run/alchemy/issues/3861, "Domain
Prove: State.make of a struct ignores constructor defaults, so every rule is read wrongly". The header of
`packages/patches/alchemy-symbolic/05-a-structs-defaults.patch` holds that address in its `Upstream` line. This page
is the note behind it; the issue's own text was not compared with this page. The patch is a diff of
`lib/Interpreter.js` and `src/Interpreter.ts` of `@alchemy.run/symbolic`, against the build this repository pins. Before
the pin at `06c177d` they were `Prove/internal/Interpreter` of `@alchemy.run/domain`.

## What happens today

The prover reads `State.make({...})` of a struct as the fields written and nothing more. The library's `make` also
gives each field left out its constructor default: one set with `Schema.withConstructorDefault`, and the tag of
`Schema.tag`.

```ts
// an example, not the test's fixture
export const Running = S.Struct({
  status: S.tag("Running"),
  reading: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
  steps: S.Int
})

// in an evolve
Started: (_meter, event) => Running.make({ steps: event.steps })
```

The real state is `{ status: "Running", reading: 0, steps }`. The prover holds `{ steps }`, so its comparison with
the real code fails and every rule of the aggregate comes back "read wrongly". An `evolve` then has to write every
field, the status and each count that starts at zero included, and the schema's defaults cannot be used in a model
that is proved.

## What the patch adds

`withDefaults(made, ast)`, called where the prover models `X.make` of a struct, before the value is assumed to fit
its schema.

| A field left out, whose default is | Is read as |
| --- | --- |
| a number, a text, a truth or `null` already there (`Effect.succeed(0)`, the tag of `Schema.tag("Open")`) | that value |
| the same, in a struct held inside the one being made | that value, in the inner struct |
| worked out when asked for (`Effect.sync`, `Effect.suspend`), a list, an `Option`, any object | "not supported": `leaves <field> of <Schema>.make to a default the prover does not read` |
| none | left out, as today |

A default is read only when the schema holds it as a success already there (`Exit.isSuccess` of
`property.type.context.constructorDefault`); nothing is run to find one. A field that was written is never
replaced. Where a default is not read the prover says so by the field's name, where before it answered "read
wrongly" for every rule with no word of why.

## What it still does not read

- **A default that is worked out**: a clock, a random id, anything behind `Effect.sync` or `Effect.suspend`.
- **A default that is not a number, a text, a truth or `null`**: a list, a record, an `Option`, a date.
- **The defaults of an event's, a rejection's or a command's own class**, which the prover builds another way.
- **A struct reached through a union or a list**: only a struct held directly in a field of the one being made is
  walked.

## How it was tested

`packages/patches/test/alchemy-symbolic/05-a-structs-defaults/`, three aggregates:

- `Meter`: a state made with only the fields that have no default. Four rules that rest on a default are proved (a
  number, a text, a truth, and a number in a struct held inside the state), two false ones are broken and shown
  with the state the real `make` builds, and the report says "Agreed with the real code" on both paths. Without the
  patch every rule is "read wrongly".
- `Clocked`: a default worked out when asked for. The rule comes back "not supported", naming the field.
- `Listed`: a default that is a list. The same.
- **Five mutants** (`mutants.json` there), each one wrong reading made in a copy of the installed package: a field
  left to its default read as not there; every default read as zero; an inner struct read without its defaults; a
  worked-out default answered as zero without running it; a list handed on as a value the prover never looked into.

`bun run beep patches prove` runs the test with this patch alone left out and the others applied: three of its
tests fail.

The model it was written for: the states of this repository's catalog model, whose cases carry their status as a
`Schema.tag` and are built in `evolve` with `Case.make({...})` and no status written.
