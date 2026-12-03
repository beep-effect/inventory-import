# Candidate `makers`

One composer per package, `Identity.make("@inventory/probe")`, whose members take a name once and call Effect's own
constructors with `<package>/<Name>`. The question for this candidate was how far makers can go before they cost more
than they save. Short answer: the types come through exactly as Effect's own calls type them, and the run-time results
are the same. The cost is that the Effect language service no longer recognises a maker's class. `classSelfMismatch`,
`schemaClassMissingBrand` and `deterministicKeys` all go silent, and the repository's own laws that look for
`S.Class`, `S.TaggedError` and `Context.Service` would each have to learn the maker forms. Measured below.

Files: `Identity.ts` (the whole surface, 417 lines), `internal/identity.ts` (the probe package's root), `scenarios.ts`,
`scenarios.test.ts` (18 run-time tests), `types.test-d.ts` (type-level assertions, type-checked only).

## 1. The surface

| Member | Signature (abridged) | Why it exists |
| --- | --- | --- |
| `make` | `<const P extends string>(pkg: P & PackageCheck<P>) => Composer<P>` | The one call in `src/internal/identity.ts`. It refuses a name that is not an npm name (capitals, a bare scope, two slashes, empty, a widened `string`). |
| `Composer<P>["package"]` | `P` | The npm name, so a law and a test can read it back. |
| `id` | `<const N>(name: N & NameCheck<N>) => \`${P}/${N}\`` | The identifier string, literal-typed, for every constructor no maker wraps: `Base.extend<X>($I.id("X"))`, `S.Error`, a test. |
| `annotation` | `<const N, const A extends Described>(name, annotations: A) => Omit<A, "identifier"> & { identifier, title }` | The record form: a check (`S.makeFilter`, `S.isPattern`) and a domain block's last argument. |
| `annotate` | data-last `(name, annotations) => (self: Sch) => Preserved<Sch>`; data-first `(self, name, annotations) => Preserved<Sch>` (`dual`) | Annotates a non-class schema and keeps its statics (LiteralKit's, `toTaggedUnion`'s). The data-first form is there for any case where a pipe trips TS2310. |
| `Class` | `<Self, Brand>(name: string) => { (fields, ClassAnnotations) ; (struct, ClassAnnotations) }` | `S.Class<Self, Brand>("<pkg>/Name")` with a required description and the title `Name`. |
| `TaggedError` | `<Self, Brand>() => <const Tag, const Fields>(tag: Tag & NameCheck<Tag>, fields, ClassAnnotations)` | Tag, identifier and title all come from one name. |
| `Opaque` | `<Self, Brand>(name: string) => <Sch>(schema: Sch, annotations) => S.Opaque<Self, Sch["Rebuild"], Brand> & ...` | The repository's dominant form, without the `.pipe(...)`. |
| `Service` | `<Self, Shape>() => <const Name, E, R, Args>(name, options?) => Context.ServiceClass<Self, \`${P}/${Name}\`, Shape> & ...` | `Context.Service` keyed `<pkg>/Name`, with the key's literal type kept. |
| `Reference` | `<Service>() => <const N>(name, { defaultValue }) => Context.Reference<Service>` | `Context.Reference`. Curried, unlike Effect's, so the name is inferred and checked while the service type is given. |
| `Middleware` | `<Self, Config>() => <const Name, const Error, const Security, RequiredForClient>(name, options?) => HttpApiMiddleware.ServiceClass<Self, \`${P}/${Name}\`, ...>` | `HttpApiMiddleware.Service`. |
| `Namer` | `Pick<Composer<string>, "id" \| "annotate" \| "annotation">` | The smallest type a factory needs to name what it builds. Every package's composer is assignable to it. |
| `NameCheck`, `PackageCheck`, `Identifier`, `Described`, `Annotation`, `Preserved`, `ClassAnnotations`, `*Maker` | types | The checks, and the makers' signatures written out. |

`Described = { readonly description: string }` is required by every annotation-taking member. All 1,458 annotation
calls in the repository already pass one.

## 2. What was removed from today's 22 members

| Today | Where its callers go |
| --- | --- |
| `create` (420) | Gone. Each file imports the package's `$I` from `internal/identity.ts`. |
| `compose` + `$XId` accessor (23, in `identity.ts`) | `Identity.make("<npm name>")` |
| template tag `` $I`X` `` (171) | Into a maker (`$I.Class<X>("X")`, `$I.TaggedError<X>()("X", ...)`, `$I.Service<X, S>()("X")`, `$I.Middleware`). `$I.id("X")` where none fits (`.extend`, an `expect`). |
| `annoteSchema` (1,284) | `annotate`, the same call with a new name |
| `annote` (92) | 59 + 25 go into the `Class` / `TaggedError` maker's annotation argument. 6 + 2 checks go to `annotation`. |
| `annoteError` (65) | The `TaggedError` maker's third argument |
| `annoteKey` string overload (17) | `S.annotateKey({ description })`. The dotted `"Form.key"` title is dropped: Effect's key annotations have no `identifier`. |
| `make` (8) | `id` |
| `annoteClass`, `annoteHttp`, generic `annoteKey<Parent>()`, `class`, `key` (2 overloads), `rebase`, `string`, `symbol`, `identifier`, `value`, `iri`, `curie`, `slug`, `vocabRegistry`, calling the composer | 0 callers. Dropped. The RDF members follow the decision. |

What is added: the six makers. `Opaque`, `Reference` and `Middleware` have no counterpart today.

## 3. The eight scenarios, before and after

"Writes" counts how many times the declared name is typed. TypeScript itself forces the class name and the `Self`
generic.

| # | Before (today) | Writes | After (this candidate) | Writes |
| --- | --- | --- | --- | --- |
| 1 | `class Shelf extends S.Opaque<Shelf, B>()(S.Struct({...}).pipe($I.annoteSchema("Shelf", { description })))` (+ `const $I = $XId.create("Shelf")` per file) | 3 (+1) | `class Shelf extends $I.Opaque<Shelf, B>("Shelf")(S.Struct({...}), { description })` (the pipe form `...pipe($I.annotate("Shelf", {...}))` stays legal) | 3 |
| 2 | ``class Count extends S.Class<Count, B>($I`Count`)(fields, $I.annote("Count", { description }))`` | 4 | `class Count extends $I.Class<Count, B>("Count")(fields, { description })` | 3 |
| 2b | ``class Signed extends Count.extend<Signed>($I`Signed`)(fields, $I.annote("Signed", {...}))`` | 4 | `class SignedCount extends Count.extend<SignedCount>($I.id("SignedCount"))(fields, { description })` | 3 |
| 3 | ``class ShelfFull extends S.TaggedError<ShelfFull, B>($I`ShelfFull`)("ShelfFull", F, $I.annoteError<ShelfFull>("ShelfFull", {...}))`` | 6 | `class ShelfFull extends $I.TaggedError<ShelfFull, B>()("ShelfFull", F, { description })` | 3 |
| 4 | ``class Counter extends Context.Service<Counter, Shape>()($I`Counter`)`` | 3 | `class Counter extends $I.Service<Counter, CounterShape>()("Counter")` | 3 |
| 4 | `const Verbose = Context.Reference<boolean>("@pkg/path/Verbose", {...})` | 2 | `const Verbose = $I.Reference<boolean>()("Verbose", {...})` | 2 |
| 4 | ``class Guard extends HttpApiMiddleware.Service<Guard>()($I`Guard`, {...})`` | 3 | `class FullShelfGuard extends $I.Middleware<FullShelfGuard>()("FullShelfGuard", {...})` | 3 |
| 5 | `const ShelfCode = S.String.pipe(S.brand("ShelfCode"), $I.annoteSchema("ShelfCode", {...}))` | 2 (+ brand) | `... S.brand("ShelfCode"), $I.annotate("ShelfCode", {...}))` | 2 (+ brand) |
| 5 | `const Side = LiteralKit([...]).pipe($I.annoteSchema("Side", {...}))` | 2 | `... .pipe($I.annotate("Side", {...}))`: statics kept (`Side.Enum`, `.is`, `.match`) | 2 |
| 5 | `const Placement = Kind.mapMembers(...).pipe(S.toTaggedUnion("kind"), $I.annoteSchema(...))` | 2 | same, with `$I.annotate`: `.cases`, `.guards`, `.match`, `.discriminants` kept | 2 |
| 5 | recursive: no instance in the repository | | `class Box extends $I.Class<Box, B>("Box")({ inside: S.Array(S.suspend((): S.Codec<Box, Box.Encoded> => Box)) }, {...})`, and `const Crate: S.Codec<Crate> = $I.annotate(S.Struct({...}), "Crate", {...})` | 3 / 2 |
| 6 | `S.makeFilter(f, $I.annote("XmlSafe", {...}))` | 2 | `S.isPattern(re, $I.annotation("ShelfLabel", {...}))`, `S.makeFilter(f, $I.annotation("EvenCount", {...}))` | 2 |
| 7 | `class Counted extends Domain.Event("Counted", F, { description })` | 1 (+ class) | `class Counted extends Domain.Event("Counted", F, $I.annotation("Counted", { description }))` | 2 (+ class) |
| 8 | the factory takes `IdentityComposer<string>` (20 members) | | `codeOf = (namer: Identity.Namer) => (name: string) => ...` | 1 at the call |

Domain blocks go up by one write: the block's name has to stay an inline literal for the prover, so the annotation
repeats it, and a law checks the two agree.

## 4. Migration as codemod rules

1. `src/internal/identity.ts`: `Id.make("inventory").$InventoryId.compose(a).$AId.compose(b).$BId` and
   `$I.compose("csv").$CsvId` become `Identity.make("<package.json name>")`, exported as `$I`. Mechanical: read the
   name from `package.json`.
2. `const $I = $XId.create("...")`: delete it and import `$I` from the package's `internal/identity.ts` (or
   `../internal/...` by depth). Mechanical. The 79 `values/` files whose segment names another module lose that
   segment. The decision allows it.
3. ``S.TaggedError<X, B>($I`X`)("X", F, $I.annoteError<X>("X", A))`` becomes `$I.TaggedError<X, B>()("X", F, A)`.
   This is mechanical when the three names agree, which they do in all 65 today. With `$I.annote(...)` as the third
   argument, the same rule applies. With a bare `{ description }` (23), the record moves across unchanged.
4. ``S.Class<X, B>($I`X`)(F, $I.annote("X", A))`` becomes `$I.Class<X, B>("X")(F, A)` (59, mechanical).
5. ``Context.Service<X, S>()($I`X`)`` and `Context.Service<X, S>()("@inventory/<pkg>/<path>/X")` both become
   `$I.Service<X, S>()("X")` when the last segment equals the class name (39 + 61). The key text changes. Research 04
   found nothing stored that holds one. The same rule turns `HttpApiMiddleware.Service` (2) into `$I.Middleware`, and
   `Context.Reference<T>("…/X", o)` (12) into `$I.Reference<T>()("X", o)`.
6. `.pipe($I.annoteSchema("X", A))` becomes `.pipe($I.annotate("X", A))` (1,284, a rename).
7. Optional: `S.Opaque<X, B>()(S.Struct(F).pipe($I.annotate("X", A)))` becomes `$I.Opaque<X, B>("X")(S.Struct(F), A)`.
   This applies only when the annotator is the struct's last pipe step.
8. `$I.annote("X", A)` passed to `S.makeFilter` / `S.refine` / `S.is*` becomes `$I.annotation("X", A)` (8), and
   `identifier: $I.make("X")` becomes `$I.id("X")`.
9. `$I.annoteKey("P.k", A)` becomes `S.annotateKey(A)` (17).
10. A domain block's `{ description, ... }` becomes `$I.annotation("<its literal name>", { description, ... })` (106).
11. `.annotate({ identifier: "X", description })` on a non-class schema becomes `.pipe($I.annotate("X",
    { description }))` (369 bare names and 14 paths, research 07).

Not mechanical:

- 48 `S.TaggedError` with neither an identifier nor annotations, every un-annotated declaration of research 02 (713
  in the catalog packages), and `Context.Service` keys with no description: a description has to be written by a
  person. The maker refuses a call without one.
- 18 `annoteSchema` names that differ on purpose from their `const` (`Profile` / `"AssertionsProfile"`): the law
  wants name = binding, so each needs a rename or an exception.
- 14 bare names declared twice within a package (13 in the CLI, `RowOutcome` in catalog/contract): one of each pair
  needs renaming.
- 4 `Domain.Decision` blocks: their name is `command.tag`, which no literal at the call gives. The annotation name
  has to be read from the command's file.
- The 3 `S.Class` with a literal identifier, and the 4 `S.TaggedError` with "another identifier": the identifier
  changes, and someone has to look at each.
- 61 service keys built from a file path whose last segment differs from the class name: a person picks the name.
- Every place that reads an error's `.name`: with the maker, `.name` is the full identifier, not the bare tag
  (Effect sets `name` from the identifier argument). Logs and `sayError` text need a look.

## 5. What a law would match, and what it checks

Each pattern is purely syntactic over oxc. "`$I`" means an identifier imported from the package's
`src/internal/identity.ts`, by any relative path, under any local name.

| Form | Syntactic pattern | Agreement checked |
| --- | --- | --- |
| Opaque maker | `ClassDeclaration C`, `superClass = Call(Call(Member($I, "Opaque"), typeArgs [Ref C, Brand], [Lit N]), [S, Obj])` | `N === C`; type arg 0 is `C` (stands in for `classSelfMismatch`); type arg 1 present (stands in for `schemaClassMissingBrand`); `Obj` has `description` |
| Opaque pipe form | `superClass = Call(Call(Member(S, "Opaque"), [Ref C, Brand]), [Call(Member(_, "pipe"), [..., Call(Member($I, "annotate"), [Lit N, Obj])])])` | as above |
| Class | `Call(Call(Member($I, "Class"), [Ref C, Brand], [Lit N]), [F, Obj])` | `N === C`, Self, brand, `description` |
| extend | `Call(Call(Member(Base, "extend"), [Ref C, ...], [Call(Member($I, "id"), [Lit N])]), [F, Obj])` | `N === C`, Self |
| TaggedError | `Call(Call(Member($I, "TaggedError"), [Ref C, Brand], []), [Lit N, F, Obj])` | `N === C`, Self, brand, `description` |
| Service / Middleware | `Call(Call(Member($I, "Service" \| "Middleware"), [Ref C, ...], []), [Lit N, ...])` | `N === C`, Self |
| Reference | `VariableDeclarator V = Call(Call(Member($I, "Reference"), [T], []), [Lit N, Obj])` | `N === V` |
| Non-class schema | `VariableDeclarator V` (top level) whose init chain holds `Call(Member($I, "annotate"), [Lit N, Obj])` in a `.pipe(...)`, or `Call(Member($I, "annotate"), [schema, Lit N, Obj])` | `N === V`; `Obj` has `description` |
| Check | `Call(Member(S, "makeFilter" \| "is*" \| "refine"), [..., Call(Member($I, "annotation"), [Lit N, Obj])])` under a top-level `V` | `N === V` |
| Domain block | `Call(Member(Domain, K), [Lit N, D, Call(Member($I, "annotation"), [Lit M, Obj])])` (what `blocksCode.ts` already finds, plus argument 2) | `M === N` |
| Package root | `src/internal/identity.ts`: `export const $I = Call(Member(Identity, "make"), [Lit P])` | `P === package.json name` |
| Refusals | `S.Class`, `S.TaggedError`, `S.TaggedClass`, `Context.Service`, `Context.Reference`, `HttpApiMiddleware.Service` called directly in a package's `src` | refused: use the maker (block classes are `Domain.*`, so they are not affected) |
| Uniqueness | every `N` above, per package | declared once |

The repository's laws that recognise today's constructors, read but not run, and what each would have to learn:

| Place | What it matches today | Sees the maker? |
| --- | --- | --- |
| `Laws/internal/shapesCode.ts:360` (`servicesNotDual`) and `:1083` | `moduleMember(call, "Context", "Service")` | No: `$I.Service` needs adding |
| `Laws/internal/shapesCode.ts:657-670` (`isSchemaClass`, `schemaClassKinds`) | the chain root's module is `effect/Schema`, member `Opaque`/`Class`/`TaggedClass`/`TaggedError` | No: `$I`'s module is `./internal/identity.ts` |
| `Laws/internal/shapesCode.ts:633-637` (`annotatedAsSchema`) | `annoteSchema` among a pipe's arguments | No: the name becomes `annotate` (one string) |
| `Laws/internal/unionsCode.ts:122-123, 160-166` | `Struct`/`Class`/`TaggedClass` calls | Probably not (`S.Class<X>("X")` shape) |
| `Laws/internal/uiHoldsCode.ts:346` (`isTaggedError`) | a property named `TaggedError` | Yes, by accident of the name |
| `SchemaIdioms/SchemaIdiomHints.rules.ts:97, 102-105` | `annoteSchema`/`annote`; `Class` 0, `TaggedError` 1 (field argument index) | The helper names need changing. The index table happens to fit the makers. |
| `ShapeRules.check.ts:301`, `CreatePackage.data.ts:383-389` | advice text and the generated `identity.ts` | Text to rewrite |
| `Laws/internal/blocksCode.ts` | the library's makers | Unaffected: blocks keep `Domain.*` |

That is 7 code places and 2 texts.

## 6. What the checks printed

`bun run scratch:check` (last lines, final run, with every candidate folder present):

```text
scratch:check OK  1 experiment, none with an install of its own; 0 dependencies accounted for
scratch:check OK  the scratchpad's configuration and 1 experiment pass the type-checker and the Effect diagnostics
```

`cd scratchpad && bunx vitest run experiments/identity/candidates/makers`:

```text
 Test Files  1 passed (1)
      Tests  18 passed (18)
```

In `types.test-d.ts`, each maker's result has exactly the type of Effect's own call: `Equals<typeof viaMaker, typeof
viaEffect>` holds for `Class` (both overloads), `TaggedError`, `Opaque`, `Service` (with and without `make`),
`Middleware` and `Reference`. Literal keys are kept (`Counter["key"]` is `"@inventory/probe/Counter"`). The statics
are kept in the types. 11 misuses are refused under `@ts-expect-error`.

### Diagnostics evidence (a deliberately wrong file, `diagnostics.probe.ts`, since removed)

Each line was written in both the maker form and Effect's own form. The checker printed only these lines for the
folder:

```text
diagnostics.probe.ts(8,46): error TS377046: The `Self` type parameter for this class should be `WrongSelfEffect`. effect(classSelfMismatch)
diagnostics.probe.ts(12,57): error TS377046: The `Self` type parameter for this class should be `WrongServiceEffect`. effect(classSelfMismatch)
diagnostics.probe.ts(12,70): error TS377049: This key does not match the deterministic key for this declaration. The expected key is `@inventory/scratchpad/experiments/identity/candidates/makers/diagnostics.probe/WrongServiceEffect`. effect(deterministicKeys)
diagnostics.probe.ts(16,44): error TS377141: Add `{ readonly brand: unique symbol }` as the second type argument. ... effect(schemaClassMissingBrand)
diagnostics.probe.ts(20,65): error TS377049: This key does not match the deterministic key for this declaration. ... effect(deterministicKeys)
diagnostics.probe.ts(24,104): error TS377045: Identifier 'RedundantEffect' is redundant since it equals the _tag value. effect(redundantSchemaTagIdentifier)
```

- (a) `classSelfMismatch`: reported for `S.Class` and `Context.Service` written directly. For the wrong `Self` on
  `$I.Class` (line 7), `$I.TaggedError` (9), `$I.Opaque` (10) and `$I.Service` (11), nothing is reported, from the
  diagnostic or from TypeScript. A class with the wrong `Self` compiles silently through a maker.
- `schemaClassMissingBrand`: reported for `S.Class` (16). Not reported for `$I.Class` (15) or `$I.Opaque` (17).
- (b) `deterministicKeys`: reported for a literal key passed to `Context.Service` (12, 20). For `$I.Service(...)("KeyMaker")`
  (21) nothing is reported, even though the literal `"KeyMaker"` would fail the formula. The rule does not recognise
  the maker as a service declaration, so a maker key is outside the rule entirely. The decision's plan to hold
  literal keys to `package-identifier` through this rule would see nothing under this candidate.
- `redundantSchemaTagIdentifier` can no longer arise: the maker's identifier is never equal to the tag.

The probe was removed, not kept under `@ts-expect-error`: the maker lines raise no error to expect, which is the
finding itself.

### TS2310

I could not reproduce TS2310 in any of these forms: a recursive non-class schema with the pipe form
(`S.Struct(...).pipe($I.annotate(...))` typed `S.Codec<Crate2>`), a recursive `S.Class` over a piped struct, an
unbranded recursive `S.Opaque` with the pipe form, or the recursive maker class. All compiled. What does fail is a
branded recursive `S.Opaque`, `S.Codec<Box, Box.Encoded>` ("`["Rebuild"].make(...)` ... Property 'brand' is
missing"), and it fails with no identity call at all (probed: `Box5`). That is an Effect and brand issue, not this
design's. So recursive records are written as `$I.Class` here. The data-first `annotate(self, name, annotations)`
stays as the escape hatch upstream documents.

## 7. Weaknesses and open choices

Weaknesses, plainly:

1. **The Effect language service goes blind.** `classSelfMismatch`, `schemaClassMissingBrand` and
   `deterministicKeys` all stop firing through makers (probed above). Anything else in the tsgo profile keyed on
   recognising `Schema.Class` or `Context.Service` is probably blind too, though only these three were probed. The
   identity law has to reproduce Self, brand and key checks syntactically. It can, since all three are visible in
   the syntax, but it is a second implementation of rules Effect already ships, and the editor's quick fixes go with it.
2. **Every existing law that recognises Effect's constructors must learn the makers** (section 5: 7 code places), and
   so must every future one. A reader who knows Effect sees `$I.Class` where Effect's docs show `S.Class`.
3. **The makers restate Effect's signatures.** Today they equal Effect's types (proven by `Equals`), but an Effect
   upgrade that changes an overload breaks them silently unless the equality tests are kept. That is 5 type
   assertions in `Identity.ts`: the statics copy, and 4 curried makers whose generic signatures TypeScript cannot
   compare with the interface ("two different types with this name exist").
4. **`.extend` gets no maker.** It is a method of the base class. It takes `$I.id("X")`, a second form to learn and
   to law-check.
5. **The `TaggedError` maker changes `.name`** to the full identifier (Effect takes `name` from the identifier
   argument). 48 of today's errors have a bare `.name`. Messages, logs and `sayError` text that print `.name` will change.
6. **The type cannot refuse a caller's `identifier`** in a class's record: Effect's declaration annotations are an
   open record, so `Omit` does not remove the key. The maker writes its identifier last, so the caller's is dropped
   (tested), but silently.
7. **The dual law.** `annotate` is dual (the schema is its subject). `annotation(name, record)`, the makers'
   inner calls and `id` have no subject in the law's sense, so the law as worded ("every function of two values or
   more ... an own object's member") would flag them. Effect's own constructors have the same shape. The package
   needs an exemption or a reading of "subject".
8. **`Reference` is curried** (`$I.Reference<T>()("X", ...)`) where Effect's is not, so the name can be inferred
   next to an explicit type. That is one more shape difference from Effect.
9. **Names are type-checked only for shape** (not empty, no `/`, no space). A widened `string` passes, so that a
   factory can forward a name. That every declaration's name is a literal is the law's job. Package names, by
   contrast, must be literal.
10. **Domain blocks write the name twice** (inline literal for the prover, and the annotation), held together only by
    the law. Block makers were not tried: research 03 found the block-files law blind to wrappers, and the prover was
    run on a wrapper only once.
11. **Module augmentation of `@alchemy.run/domain`'s `Annotations`** (`identifier?`, `title?`) is global to the
    program. In the scratchpad it reaches every experiment. In the repository it would live in one place in the
    domain packages.
12. **The Opaque maker saves no write** (3 before, 3 after). It removes a `.pipe` and makes the description
    required, and that is all. It also adds another form the opaque-structs law has to accept.

Open choices (each Benjamin's):

- Makers, or Effect's own constructors with `$I.id("X")` / `$I.annotation("X", ...)` as plain arguments? The makers
  save 1 to 3 writes on classes and errors, and cost the language-service diagnostics and the laws' recognition.
  The plain-argument form keeps every Effect diagnostic except `deterministicKeys`, which reads only literals. It
  writes the name 4 times for a class and 5 for an error, and the law checks they agree.
- Keep `$I.Opaque` as a maker, or keep only the pipe form `S.Opaque<X, B>()(S.Struct(...).pipe($I.annotate(...)))`?
  It is 614 of 618 classes either way, the count is equal, and the pipe form keeps the language service's view.
- `title` set to the bare name in every record. Effect has no default title, and `title` would let
  `Document.rules.ts` stop recovering the short name. Keep it, or drop it?
- Identifier of a `TaggedError` and of an Event/Rejection: the full `<pkg>/<Name>`, as here, or the bare tag? The
  full form renames OpenAPI components (`_inventory_probe_ShelfFullEncoded`) and `.name`, and avoids collisions.
- Should the law refuse `S.Class` / `Context.Service` written directly in a package (so the makers are the only
  form), or accept both forms when the name comes from the composer?

Nothing needs Benjamin before the comparison of candidates. The open choices above are for that round.
