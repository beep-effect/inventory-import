---
type: Standard
title: Identity
description: Every package names its declarations through one composer with three verbs, id, annotate and named, each name a PascalCase literal under the package's npm name; what the types refuse, the eight rules the identity law will hold from step 2 of goals/identity, and what the composer does not name.
tags: [schema, effect, engineering]
status: draft
reach: offered to beep-effect
---

My rules, 2026-12-03 (the work is [goals/identity](../../goals/identity/PLAN.md); the answers are the files of
[explorations/identity/decisions](../../explorations/identity/decisions/)). A declaration's name is written once, as a
literal, beside Effect's own constructor, and an identifier is the package's npm name, a `/` and that name:
`@inventory/kernel/Role`.

**Where this stands.** The composer is `@beep/identity-next/Identity`
(`packages/foundation/modeling/identity-next`), built under that name until the vendored `@beep/identity` is deleted
at the goal's close, when it takes the name `@beep/identity`. No package's `src` uses it yet
(`@inventory/usage-domain`'s tests hold the cases that need `LiteralKit` or a block): until a package is swept
(`packages/kernel` in step 2, the others in the plan's rows 3 to 29) it uses the old composer of
`@beep/identity/packages`, and the law that holds the rules below comes with step 2. Today the types are what is
checked.

## The composer line

A package that declares a schema, a service or a block has `src/internal/identity.ts`, one import and one statement,
the literal its `package.json` name:

```ts
import * as Identity from "@beep/identity-next/Identity"

export const $I = Identity.make("@inventory/kernel")
```

Check: held by the law from step 2 of goals/identity (rule 1 below).

## The three verbs

- **`$I.id("Name")`**, where Effect's constructor takes a string: the identifier argument of `S.Class`,
  `S.TaggedError`, `S.TaggedClass`, `S.Error`, `.extend`, `Model.Class`, `Context.Service`, `Context.Reference` and a
  middleware's `Service`. The record stays a plain `{ description }`, and a tagged error's tag stays the short name.

  ```ts
  class Clock extends Context.Service<Clock, ClockShape>()($I.id("Clock")) {}
  ```

- **`$I.annotate("Name", { description })`**, for a schema that is not a class, last in its pipe. It keeps the
  schema's statics (a `LiteralKit`'s `Enum`, a tagged union's `cases` and `match`). Data-first,
  `$I.annotate(schema, "Name", { description })`, for a recursive schema. An `S.Opaque` class is named by annotating
  the struct inside it: `S.Opaque<Shelf, Brand>()(S.Struct(fields).pipe($I.annotate("Shelf", { description })))`.

  ```ts
  // literal-case: Better Auth organization roles
  const Role = LiteralKit(["admin", "viewer"]).pipe($I.annotate("Role", { description: "What a member may do" }))
  ```

- **`$I.named("Name", { description })`**, the record of a `@alchemy.run/domain` block and of a schema's wire side
  (`S.annotateEncoded`). The block keeps its own literal name.

  ```ts
  class Counted extends Domain.Event("Counted", fields, $I.named("Counted", { description: "One was counted" })) {}
  ```

A check (`S.makeFilter`, `S.isPattern`) takes a plain `{ description }` and no name: Effect gives a check's identifier
to every schema that ends with it, so the schema is what is named.

## What the types refuse

Each refusal prints its reason as the compiler's message:

- a name that is not one literal: a `string`, a union, a template with a hole;
- a name that does not start with a capital A to Z, holds anything but ASCII letters and digits after it, or is longer
  than 100 characters;
- a package name that is not one npm name of at most 214 characters;
- a record with no `description`, an empty one, an `identifier` of the caller's own, a key neither Effect nor the domain
  library knows (a typo), or an index signature that would hide one;
- an `annotate` record whose keys do not fit the schema's type (`examples`, `toEquivalence`, `toFormatter`);
- `annotate` on a class: `S.Class` and `S.TaggedError` take their name from `id`, and `S.Opaque` from the struct
  inside it, annotated;
- a pipeable `annotate` kept in a const with no schema in sight.

The keys of the ontology pointer (`term`, `path`, `noTerm`) are declared to Effect's annotations in
`@beep/vocabulary`'s `Pointer.ts`, so a mark spread into a record is accepted.

Check: the package's type tests, `test/Composer.types.ts`, read by its type-check (`bun run check`); the ones that
need `LiteralKit` or the pointer helpers are in `packages/usage/domain/test/IdentityComposer.types.ts`.

## The rules the law holds

The law is `bun run beep laws identity`, in `bun run check` from step 2 of goals/identity; none of the rules is
checked today. The law reads `src` only, without types, and covers a package once its `identity.ts` is made with the
new composer.

1. **The file.** `src/internal/identity.ts` is one import of the identity package and
   `export const $I = Identity.make("<literal>")`, the literal equal to `package.json`'s name. Nothing else calls
   `Identity.make`; no file imports another package's composer; `$I` appears only as `$I.id(`, `$I.annotate(`,
   `$I.named(` or the first argument of a factory, never aliased, destructured or re-exported. The composer's import
   is recognised by resolving its path. A workspace whose `src` declares anything rule 5 names, and has no such file,
   is refused. Held by the law from step 2 of goals/identity.
2. **The literal.** A name is a string literal in the verb's fixed place, in either form of the verb. Held by the law
   from step 2 of goals/identity.
3. **What it says.** A name is the name of the class or const it names, first letter capital. Where another
   declaration of the package already has that name, it ends with it behind a prefix the writer chooses
   (`$I.id("ItemState")` for `class State`). A tagged error's or tagged class's tag is its class's name, written as a
   literal. A block's name is its own literal first argument; a `Domain.Decision`'s is its class. A factory called
   with `$I` and a literal names the const it is bound to. Held by the law from step 2 of goals/identity.
4. **Once.** No two declarations of a package share a name, except a schema's wire side
   (`S.annotateEncoded($I.named(...))`), which may repeat the name of the schema it sits on. Held by the law from
   step 2 of goals/identity.
5. **Everything.** Each schema class (`S.Class`, `S.TaggedError`, `S.TaggedClass`, `S.Error`, `S.Opaque`,
   `Model.Class`, `.extend`) at any depth, each schema reachable from another file (an `export const`, a member of an
   exported object, a namespace member, a default export), each `Context.Service`, `Context.Reference`,
   `HttpApiMiddleware.Service` and `RpcMiddleware.Service` key, and each `@alchemy.run/domain` block that takes a
   record is named through the composer. A string-literal key and an `identifier` key in any record are refused.
   `Domain.Relation` takes no name. A `Domain.RequestContext` key is a string literal of three parts,
   `<package.json name>/<Segment>/<ClassName>`, as the two are today: the composer does not write it. Held by the law
   from step 2 of goals/identity.
6. **Descriptions.** A class's or an error's record is a plain record with a `description` that is a string literal
   and not empty. A check's record (`S.makeFilter`, `S.is*`) is plain and has no name. Held by the law from step 2 of
   goals/identity.
7. **Places.** `$I.id` is an identifier argument, never a tag. `$I.named` is a block's last argument or the argument
   of `S.annotateEncoded`, never a class's or an error's record, a check's, or Effect's own `.annotate`.
   `$I.annotate` is the last naming step of its pipe: after it only `S.brand`, a constructor or decoding default,
   `S.annotateKey`, `S.annotateEncoded`, `withStatics` and `S.toTaggedUnion` may follow, and one schema has one. Held
   by the law from step 2 of goals/identity.
8. **Self.** A middleware's `Service` has its own class as its first type argument. Held by the law from step 2 of
   goals/identity.

## What the composer does not name

- A span, a metric, a `Config` key, an endpoint, a struct field, a brand, an atom or a Cloudflare resource.
- A test, a story or a fixture: the law does not read one. A test that names a fixture uses its package's `$I`, and
  the law requires nothing of it.
- A term of the ontology: no IRI, CURIE, authority or registry (`term`, `path`, `noTerm` stay the pointer's).
- A check: it carries a plain record and no name.
- A `Domain.RequestContext`: it keeps its literal key.
- A `Domain.Relation`: it takes no name.

The composer wraps no Effect constructor: there is no maker such as `$I.Class`.
