# Candidate `names`: the name first

A name is a value. A package's composer `$I` is a function: `$I("StorageUnavailable")` gives a `Name`, and every
declaration reads what it needs from that one value: `.id` (the identifier string), `.annotations({ description })`
(a record) or `.annotate({ description })` (a pipeable annotator that keeps a schema's statics). Effect's constructors
are not wrapped: each one is called as Effect documents it, and the name goes into the place Effect already has for
it.

Files: `Identity.ts` (the whole surface), `internal/identity.ts` (the probe package's root), `scenarios.ts`,
`scenarios.test.ts` (run-time), `Identity.types.test.ts` (type-level, with `@ts-expect-error` for every misuse).

## 1. The surface

| Member | Signature | Why it exists |
| --- | --- | --- |
| `make` | `<const P extends string>(packageName: P, ...refused: PackageRefusal<P>) => Composer<P>` | The one call in `src/internal/identity.ts`; its literal is what the law compares with `package.json`. |
| `Composer<P>` | `Namer<P> & { readonly package: P }` | The package's one composer; `package` lets a test or a tool read which package it names for. |
| `Namer<P>` | `<const N extends string>(name: N, ...refused: NameRefusal<N>) => Name<P, N>` | The ability to name things, as a type: what a factory takes when it must choose names itself. |
| `Name<P, N>` | `{ id, name, annotations, annotate }` | One name: everything a declaration needs, read from one value. |
| `Name.id` | `` `${P}/${N}` `` | The identifier, literal type kept: the first argument of `S.Class`, `S.TaggedError`, `Context.Service`, `Context.Reference`, `HttpApiMiddleware.Service`. |
| `Name.name` | `N` | The bare name, for code that needs the leaf (a tag derived in a factory, a short OpenAPI component name). |
| `Name.annotations` | `<const E extends Extras>(extras: E) => Annotation<Id, N, E>` | A record `{ ...extras, identifier, title }` for a check, a class's second argument or a domain block. |
| `Name.annotate` | `<Sch extends S.Top>(extras: SchemaExtras<Sch>) => (self: Sch) => Preserved<Sch>` | Annotates a non-class schema in a pipe and copies its own statics (LiteralKit, `toTaggedUnion`) onto Effect's rebuild. |
| `Extras` | `{ readonly description: string; readonly identifier?: never; readonly [k: string]: unknown }` | A description is required (all 1,458 of today's calls pass one); the identifier is the name's, never the caller's. |
| `Annotation<Id, N, E>` | `Omit<E, "identifier"> & { identifier: Id; title: E["title"] or N }` | The record's type, with the identifier and the title as literals. |
| `SchemaExtras<Sch>` | `S.Annotations.Bottom<Sch["Type"], …> & { description: string; identifier?: never }` | Effect's own record for that schema, so `examples` are checked against the schema's type. |
| `Preserved<Sch>` | `Sch["Rebuild"] & Omit<Sch, keyof Sch["Rebuild"] \| keyof S.Top>` | The annotated schema's type, statics included. |
| `PackageRefusal<P>`, `NameRefusal<N>` | `[]` or `[refused: "<reason>"]` | The type-level checks, as rest arguments so a composer stays assignable to `Namer`. |

Every function takes one value, so the dual law has nothing to ask of this package (the `refused` rest arguments are
always empty in a call that compiles; see weaknesses). Nothing throws: `make` cannot fail at run time because a wrong
name does not compile, and the law reads the literal. No `Map`, no `Set`; Effect modules are imported whole. Two type
assertions remain, each commented with why (`preserve`'s return, which TypeScript cannot follow through `Reflect`;
the record's spread of a generic `E`).

## 2. What was removed from today's 22 members, and where each caller goes

| Today | Sites | Goes to |
| --- | --- | --- |
| template tag `` $I`X` `` | 171 | `$I("X").id` (keeps the literal type, which the tag lost) |
| `create(segment)` | 420 | deleted: nothing comes between package and name; files import `$I` from `./internal/identity.ts` |
| `compose(…).$XId` | 23 | deleted: `Identity.make("<npm name>")` in each `identity.ts` |
| `annoteSchema(name, extras)` | 1,284 | `$I("name").annotate(extras)` |
| `annote(name, extras)` | 92 | in a class's last argument: the bare `extras` (or `$I("name").annotations(extras)` to keep the title); in a check: `$I("name").annotations(extras)` |
| `annoteError<X>(name, extras)` | 65 | the bare `extras`, with `$I("X").id` as the identifier argument when the call had none |
| `annoteKey(key, extras)` (string overload) | 17 | `S.annotateKey(extras)` (SF-1); a key has no identifier in Effect's `Annotations.Key` |
| `make(name)` | 8 | `$I("name").id` |
| `annoteClass`, `annoteHttp`, `annoteKey<Parent>()`, `class`, `key` (both), `rebase`, `string()`, `symbol()`, getters `identifier`, `value`, `iri`, `curie`, `slug`, `vocabRegistry`, plain call | 0 | dropped, no caller (decision: the RDF half is dropped). `$I.package` replaces the `identifier` getter for a tool that wants it. |

## 3. The eight scenarios, before and after

Counts are the times the name is written. TypeScript forces two for a class (the class and `Self`); "file line" is
today's `const $I = $XId.create("…")`, one per file, gone after.

| # | Before (today's API) | n | After (this design) | n |
| --- | --- | --- | --- | --- |
| 1 | `class Bin extends S.Opaque<Bin, B>()(S.Struct({…}).pipe($I.annoteSchema("Bin", { description })))` + file line | 3 | `class Bin extends S.Opaque<Bin, B>()(S.Struct({…}).pipe($I("Bin").annotate({ description })))` | 3 |
| 2 | ``class Supplier extends S.Class<Supplier, B>($I`Supplier`)(fields, $I.annote("Supplier", { description }))`` | 4 | `class Supplier extends S.Class<Supplier, B>($I("Supplier").id)(fields, { description })` | 3 |
| 2b | ``class C extends Supplier.extend<C>($I`C`)(fields, $I.annote("C", {…}))`` | 4 | `class C extends Supplier.extend<C>($I("C").id)(fields, $I("C").annotations({…}))` (title kept) or bare `{…}` | 4 or 3 |
| 3 | ``class E extends S.TaggedError<E, B>($I`E`)("E", fields, $I.annoteError<E>("E", {…}))`` | 6 | `class E extends S.TaggedError<E, B>($I("E").id)("E", fields, { description, httpApiStatus })` | 4 |
| 4 | ``class Shelves extends Context.Service<Shelves, Shape>()($I`Shelves`)`` | 3 | `class Shelves extends Context.Service<Shelves, Shape>()($I("Shelves").id)` | 3 |
| 4b | ``const Verbose = Context.Reference<boolean>($I`Verbose`, {…})`` | 2 | `const Verbose = Context.Reference<boolean>($I("Verbose").id, {…})` | 2 |
| 4c | ``class Gate extends HttpApiMiddleware.Service<Gate>()($I`Gate`, {…})`` | 3 | `class Gate extends HttpApiMiddleware.Service<Gate>()($I("Gate").id, {…})` | 3 |
| 5a | `const Sku = S.NonEmptyString.pipe(S.brand("Sku"), $I.annoteSchema("Sku", {…}))` | 3 | `… .pipe(S.brand("Sku"), $I("Sku").annotate({…}))` | 3 |
| 5b | `const Unit = LiteralKit([…]).pipe($I.annoteSchema("Unit", {…}))` | 2 | `const Unit = LiteralKit([…]).pipe($I("Unit").annotate({…}))` (statics kept) | 2 |
| 5c | `const W = S.Union([…]).pipe(S.toTaggedUnion("_tag"), $I.annoteSchema("W", {…}))` | 2 | `… .pipe(S.toTaggedUnion("_tag"), $I("W").annotate({…}))` (statics kept) | 2 |
| 5d | recursive ``S.Class<Folder, B>($I`Folder`)(fields, $I.annote("Folder", {…}))`` | 4 | `S.Class<Folder, B>($I("Folder").id)(fields, { description })` | 3 |
| 6 | `const BinCode = S.String.check(S.isPattern(re, $I.annote("BinCode", {…})))` | 2 | `… S.isPattern(re, $I("BinCode").annotations({…}))` | 2 |
| 7 | `class Counted extends Domain.Event("Counted", fields, { description })` (no identity at all) | 2 | `class Counted extends Domain.Event("Counted", fields, $I("Counted").annotations({ description }))` | 3 |
| 8 | `makeX($I, …)` typed `IdentityComposer<string>` (20 members), names minted inside | 1 + inside | `export const PagedBins = Paged(Bin, $I("PagedBins"))`, the factory typed `Identity.Name` | 2 |

Scenario 7 is the one place a name is written once more than today, because today the blocks have no identity at all;
the extra write is what the law compares with the block's literal. Scenario 2's bare record drops the `title` that
`annote` wrote; `annotations` keeps it at the cost of one more write (open choice 1).

### The ergonomic space, as tried

- **Inline `$I("X")` at each use, against a declared `const N = $I("X")` per name.** The const gives a tagged error
  three writes (`S.TaggedError<E, B>(N.id)(N.name, fields, N.annotations({…}))`), but the const needs a name of its
  own: a generic `N` clashes as soon as a file declares two things, and a specific one (`StorageUnavailableName`)
  writes the name again. So the inline form is the fewest written names that stay readable, and the const is not
  part of the design. A tagged error keeps its literal tag, which is also what the wire and `catchTag` read, and
  the law compares it.
- **Spreading or passing the name whole where Effect takes `(identifier)(fields, annotations)`.** Not possible: Effect's
  class constructors are curried, the identifier alone in the first call and the record last in the second, with the
  fields between. A spread `(...N.args(fields, extras))` could be typed (not tried) but hides the call shape the language service and
  the law read (`classSelfMismatch`, `schemaClassMissingBrand` and `redundantSchemaTagIdentifier` all parse the
  `extends` expression).
- **One call form for both the string and the record (a callable that is also a string).** A string primitive cannot
  carry members, and a `String` object would break `Context` (by reading, not tried): `Context` is a `Map` keyed by `key.key`, which
  compares objects by reference, so two equal names would be two slots.
  A name that is callable for its record (`$I("X")({ description })`) saves one word and reads as a puzzle. So
  `.id` is the string and `.annotations` the record.
- **Returning the string from `$I("X")` and putting the annotators on the composer (`$I.annotate("X", extras)`).**
  Shorter at the 171 + 61 + 71 string sites, but every annotator then takes two values and must be `dual`
  (`$I.annotate(extras)("X")` as its data-last form, which reads backwards). The name record keeps every function at
  one value. That settled it.
- **Is the name value worth it where the annotator alone is enough (S.Opaque, non-class schemas)?** It costs nothing
  there: `$I("Bin").annotate({…})` is today's `$I.annoteSchema("Bin", {…})` with the name moved left, and it is the
  same call shape the law reads everywhere else.
- **The recursive class.** With the house rule's typed suspend (`(): S.Codec<Folder, Folder.Encoded> => Folder`), the
  pipe form `S.Struct({…}).pipe($I("Folder").annotate({…}))` compiled, with an `examples` key too: TS2310 did not
  come back in any form tried. An untyped `S.suspend(() => Folder)` fails with TS2506 in every form, the annotator's
  or not, and upstream's workaround (the annotator applied directly) is refused by `missedPipeableOpportunity`. Found
  on the way: a struct annotated before it is handed to `S.Class` keeps the annotation on the struct, so
  `resolveDescription(Folder.ast)` reads `undefined` (a test failed until the record moved to the class's second
  argument). The law must say so (section 5). Not reproduced: TS2310 itself. The escape hatch, should a case trip,
  is the record form `x.annotate($I("X").annotations({…}))`, which infers nothing.

## 4. The migration, as codemod rules

| Rule | From | To | Sites | Mechanical |
| --- | --- | --- | --- | --- |
| M1 | `src/internal/identity.ts`, either flavour | `export const $I = Identity.make("<package.json name>")` | 18, plus a new file in 17 packages | yes |
| M2 | `const $I = $XId.create("…")` and the import of `$XId` | deleted; `import { $I } from "./internal/identity.ts"` (path relative) | 420 | yes, but 14 inline chains need the AST (7 with the segment on a later line) |
| M3 | `` $I`X` `` | `$I("X").id` | 171 | yes |
| M4 | `$I.annoteSchema("X", E)` | `$I("X").annotate(E)` | 1,284 | yes |
| M5 | `$I.annote("X", E)` as a class's last argument | `E` (or `$I("X").annotations(E)`, per open choice 1) | 59 + 25 | yes |
| M6 | `$I.annote("X", E)` in a check | `$I("X").annotations(E)` | 8 | yes |
| M7 | `$I.annoteError<X>("X", E)` | `E`, and `$I("X").id` inserted as the identifier argument where there was none | 65 | yes |
| M8 | `$I.annoteKey("P.k", E)` | `S.annotateKey(E)` | 17 | yes |
| M9 | `$I.make("X")` | `$I("X").id` | 8 | yes |
| M10 (identity:fix, new) | a class with no identifier, a literal key, a bare block record | `$I("<ClassName>").id`, `$I("<lit>").annotations(E)` | 48 + 23 + 61 + 106 | yes, the value of 61 keys changes |

What it cannot do mechanically:

- **The 14 leaf names used in more than one file of their package** (13 in `@beep/repo-cli`, `RowOutcome` in
  catalog/contract): with nothing between, each pair collides. About 28 sites need a person to rename one of each pair.
- **The 18 deliberate mismatches** (`const Profile` annotated `"AssertionsProfile"`): the codemod keeps the literal,
  so nothing breaks, but the agreement law refuses them until the const or the name is renamed (open choice 4).
- **The 2 `annoteSchema` calls in arrow functions**, which have no const to agree with: factories, written as
  scenario 8.
- **`@beep/utils`'s second composer** (`$RepoUtilsId`, two files): one package, one composer; a person picks.
- **Test files' names** (`"<Module>Test"`, `"test/<file>"` segments) become bare names in the package's one
  namespace; collisions among tests and with `src` are likely and not counted.

So about 50 of the 2,080 sites, plus every test-only collision, need a person.

## 5. What a law matches, syntactically, and what it checks

Every form is recognisable without types: the callee `$I` is the binding imported from the package's
`internal/identity.ts` (the law resolves the import path, as `blocksCode.ts` resolves `@alchemy.run/domain`), its
one argument a string literal, and the member read after it one of `id`, `annotations`, `annotate`.

| Form | Pattern | Agreement checked |
| --- | --- | --- |
| Root | `export const $I = Identity.make("<lit>")`, the only statement of `src/internal/identity.ts` beside the import | `<lit>` equals `package.json` `name` |
| Name call | `$I("<lit>")` followed by `.id`, `.annotations(…)` or `.annotate(…)` | `<lit>` is a string literal (no template, no variable); `$I` is never passed bare except to a reviewed factory |
| Schema class | `class C extends S.Class\|S.TaggedClass\|S.Error\|S.TaggedError\|Model.Class<C, …>($I("N").id)(…)`, and `class C extends X.extend<C>($I("N").id)(…)` | `N` = `C` |
| Tagged | the same, second call `("T", …)` | `T` = `N` |
| Class record | the class's last argument | an object literal or `$I("N").annotations(…)` with the same `N`; never a struct annotated by `$I(…).annotate` handed to `S.Class` (the record would sit under the class) |
| Opaque | `class C extends S.Opaque<C, …>()(<expr>.pipe(…, $I("N").annotate(…)))` or `<expr>.annotate($I("N").annotations(…))` | `N` = `C`; the annotator is the pipe's last argument |
| Service | `class C extends Context.Service<C, …>()($I("N").id…)`, `HttpApiMiddleware.Service<C, …>()($I("N").id…)`, `RpcMiddleware.Service` alike | `N` = `C` |
| Reference | `const V = Context.Reference<…>($I("N").id, …)` | `N` = `V` |
| Top-level schema | `export const X = <expr>.pipe(…, $I("N").annotate(…))` | `N` = `X` |
| Check | `S.makeFilter(f, $I("N").annotations(…))`, `S.isPattern(re, $I("N").annotations(…))`, any `S.is*` taking a record | `N` = the enclosing const when the check is its whole value; otherwise only uniqueness |
| Domain block | `Domain.<Kind>("<lit>", <def>, $I("N").annotations(…))` (the library's maker, under whatever name it is imported) | `N` = `<lit>`; for `Decision(Cmd, …)`, `N` = the class name |
| Factory | `F(<subject>, $I("N"))` or `<subject>.pipe(F($I("N")))` as a const's value | `N` = the const |
| Per package | every `$I("N")` literal | each `N` declared once; repeats inside one top-level statement (`.id` and `.annotations` of one class) count once |

The language service keeps its share (tried, section 6): `classSelfMismatch` still reads the `Self` of `S.Class`,
`S.TaggedError` and `Context.Service` written with `.id`; `schemaClassMissingBrand` and
`redundantSchemaTagIdentifier` are untouched. `deterministicKeys` reads only string literals, so it says nothing of a
`$I("N").id` key, right or wrong: the identity law owns service keys.

## 6. What the checks printed

Tests, `cd scratchpad && bunx vitest run experiments/identity/candidates/names`:

```text
 Test Files  2 passed (2)
      Tests  21 passed (21)
```

The 21 include `Verify.aggregate(Shelf)`: the prover finds the aggregate whose annotation comes from
`$I("Shelf").annotations(…)` and proves its rule.

Type-check, `bun run scratch:check` (all candidates at that moment):

```text
scratch:check OK  1 experiment, none with an install of its own; 0 dependencies accounted for
scratch:check OK  the scratchpad's configuration and 1 experiment pass the type-checker and the Effect diagnostics
```

Diagnostics, from a deliberately wrong file in this folder (removed after the run), `bun run scratch:check` printed
for this folder:

```text
zz-wrong.ts(7,41): error TS377046: The `Self` type parameter for this class should be `WrongClass`. effect(classSelfMismatch)
zz-wrong.ts(8,47): error TS377046: The `Self` type parameter for this class should be `WrongError`. effect(classSelfMismatch)
zz-wrong.ts(10,51): error TS377046: The `Self` type parameter for this class should be `WrongService`. effect(classSelfMismatch)
zz-wrong.ts(12,87): error TS377049: This key does not match the deterministic key for this declaration. The expected key is `@inventory/scratchpad/experiments/identity/candidates/names/zz-wrong/LiteralKey`. effect(deterministicKeys)
zz-wrong.ts(14,38): error TS377141: Add `{ readonly brand: unique symbol }` as the second type argument. ... effect(schemaClassMissingBrand)
zz-wrong.ts(15,96): error TS377045: Identifier 'TagEqualsId' is redundant since it equals the _tag value. effect(redundantSchemaTagIdentifier)
```

- (a) `classSelfMismatch` is reported for `S.Class`, `S.TaggedError` and `Context.Service` keyed by `$I("…").id`. It
  is not reported for a wrong `Self` on `S.Opaque` or `HttpApiMiddleware.Service`, and not with plain Effect forms
  either (tried with a literal identifier and no composer): the gap is the language service's.
- (b) A service keyed by `$I("SomethingElse").id` on `class Mismatched` drew nothing: `deterministicKeys` reads only
  literals. A literal key `"@inventory/probe/LiteralKey"` was refused, and the key it expects is the file-path
  formula (`<package>/<dir>/<file>/<Class>`), which decision 1 rejected. So with the profile as it is, a literal
  key cannot follow decision 1: the law must require `$I("N").id` for keys, or the profile's `keyPatterns` must move
  to `package-identifier`.

## 7. Weaknesses and open choices

Weaknesses:

- **`.id` at every class and service** (about 300 sites) is a word today's tag did not need.
- **A domain block writes its name one more time than today** (scenario 7), and an event or rejection's schema
  identifier becomes the path, which renames its OpenAPI and JSON Schema component (`_inventory_probe_ShelfFullEncoded`)
  and Effect's "Expected …" message. No served document changes today (research 03).
- **The `refused` rest arguments** make a refused call say only `TS2554: Expected 2 arguments, but got 1.` (tried:
  `$I("a/b")`, the whole line the checker printed); the reason is the missing argument's label, seen where the editor
  shows the signature. An intersection check (`N & Check<N>`) gave a clearer error but made a composer unassignable
  to `Namer` (tried; it is what the other candidates' type errors show too). They also make `make` and the namer two-parameter functions
  to a syntactic reader; the dual law must not count an always-empty rest.
- **`Context.Reference` and `HttpApiMiddleware.Service` widen the key to `string`** (Effect's signatures, tested), so
  the literal type `.id` carries survives only on `Context.Service`.
- **`preserve` drops silently** a static the rebuilt schema refuses (never throws); a missing static then shows at
  its user's type-check, not at the annotation.
- **A factory that takes the whole `Namer`** (`listOf($I)`) mints names the law cannot read at the call. The design
  prefers a `Name` parameter and leaves the `Namer` form to a reviewed exception.
- **Not checked:** the prover on a whole model, Explore, the lock; `S.TaggedClass`, `S.Error`, `Model.Class`,
  `RpcMiddleware.Service` (same call shape, not written here); the TS2310 case upstream recorded, which did not
  reproduce.
- **No augmentation of `@alchemy.run/domain`'s `Annotations`.** It is not needed for typing (a call's result is not a
  fresh literal, so extra keys pass), and every candidate shares one type-check project, where one candidate's
  `identifier?: string` merged against another's would fail. The tests read `identifier` with `Reflect.get`. In the
  package it would be one file: `declare module "@alchemy.run/domain" { interface Annotations { readonly identifier?: string; readonly title?: string } }`.

Open choices:

1. **Title on classes.** A bare record (3 writes) leaves `title` unset, as Effect does; `$I("X").annotations(…)` (4)
   keeps today's title in JSON Schema. Recommended: the bare record, since only `identifier` is read downstream and
   the OpenAPI rule already takes the last path part.
2. **The exported composer's name.** `$I` in every package (the law looks for one name) against `$KernelId`-style names
   (readable in an import list). Recommended: `$I`.
3. **Domain block identity on events and rejections.** Keep the path identifier the record puts on their schemas, or
   give blocks a record without `identifier` (a `.describe` member) so their schema identifier stays the tag.
4. **The 18 deliberate prefixes.** Rename the consts to the names, or let the law accept a name that ends with the
   const's name.
5. **The `name` member.** Kept for factories and tooling; nothing in the scenarios needs it but the tests. Drop it if
   nobody wants the leaf.
