# Candidate `tokens`: the composer mints tokens, Effect builds the thing

Effect's own constructors stay at every call site: `S.Class`, `S.TaggedError`, `S.Opaque`, `Context.Service`,
`HttpApiMiddleware.Service`, `S.makeFilter`, `Domain.Event`. The composer only mints what those constructors already
take: an identifier string with its literal type, an annotation record, and a pipeable annotator that keeps a
schema's own statics. A reader, the Effect language service and the repository's laws all see Effect, and each form
a law must find is a call of `$I.<member>("<literal>", ...)` in a fixed argument position.

Files: `Identity.ts` (the whole surface), `internal/identity.ts` (the probe package's root), `scenarios.ts` (the
eight scenarios), `scenarios.test.ts` (run-time assertions), `types.test-d.ts` (type-level assertions and refused
misuse).

## 1. The surface

One function, one interface of three members, and the types they speak in.

| Member | Signature | Why it exists |
| --- | --- | --- |
| `make` | `<const P extends string>(packageName: P & PackageName<P>) => Composer<P>` | The one call of `src/internal/identity.ts`, taking the `package.json` name as a literal the law can compare. |
| `Composer#id` | `<const N extends string>(name: N & Name<N>) => \`${P}/${N}\`` | The identifier argument of every class and service constructor, with the literal type `Context.Service` keeps as its key. |
| `Composer#annotation` | `(name, extras: Extras extends Described) => Omit<Extras, "identifier"> & { identifier: \`${P}/${N}\` }`, plus the data-last `annotation(extras)(name)` | The record for where Effect or the domain library takes a record: a check (`S.makeFilter`, `S.isPattern`) and a block's last argument. |
| `Composer#annotate` | dual: `annotate(name, extras: SchemaExtras<S>) => (self: S) => Annotated<S>` and `annotate(self, name, extras)` | A non-class schema's annotation, keeping its own statics (a tagged union's `cases`, `match`, `guards`), which Effect's `.annotate` drops. |
| `Composer<P = string>` | interface of the three members | The type of a package's composer, and with no argument the smallest type a factory receives to name things. |
| `Name<N>` | `never` for `""` or a name with `/` | Refuses the two names that cannot be one, at the call. |
| `PackageName<P>` | `never` for what cannot be an npm name (capitals, a space, an empty part, a second `/`, a bare scope) | Refuses a root that the law would refuse anyway, earlier. |
| `Described` | `{ readonly description: string; readonly identifier?: never }` | Every annotation the composer makes has a description and no identifier of the caller's. |
| `Annotation`, `Annotated`, `SchemaExtras` | result and argument types | Named so a factory or a test can write them. |

The members the probe package uses, with the export named `$I` in every package:

```ts
// src/internal/identity.ts
export const $I = Identity.make("@inventory/probe")
```

What it does not have: no per-file step, no `compose`, no template tag, no `title`, no `schemaId`, no authority or
IRI, no key annotation (fields keep Effect's own `S.annotateKey({ description })`), no class maker, no service maker,
no block maker.

## 2. What was removed from today's 22 members, and where each caller goes

Counts are research 01's (2,080 sites).

| Today | Sites | Goes to |
| --- | --- | --- |
| `Id.make("inventory").$InventoryId.compose(...)...` and `$I.compose("csv").$CsvId` (root) | 18 files | `Identity.make("<package.json name>")` |
| `compose` | 23 | removed: the root is one call |
| `create` | 420 | removed: every file imports the package's `$I` (decision: package + name) |
| template tag `` $I`X` `` | 171 | `$I.id("X")` |
| `make` | 8 | `$I.id("X")` |
| `annote` as a class's annotation (`S.Class` 59, `S.TaggedError` 25) | 84 | a plain record `{ description, ... }`; the class's `$I.id("X")` already sets the identifier (Effect writes it into the AST) |
| `annote` in a check (`S.makeFilter` 6, `S.refine` 2) | 8 | `$I.annotation("X", { description })` |
| `annoteSchema` | 1,284 | `$I.annotate("X", { description })` |
| `annoteError` | 65 | a plain record, with `$I.id("X")` as the class's identifier argument |
| `annoteKey(string, ...)` | 17 | `S.annotateKey({ description })`: nothing reads the key's `identifier` or `title` (searched in `form` and `access-web`) |
| `annoteKey<Parent>()`, `annoteClass`, `annoteHttp`, `class`, `key`, `rebase`, `string`, `symbol`, the getters `identifier`, `value`, `iri`, `curie`, `slug`, `vocabRegistry`, calling a composer | 0 | removed, no caller |

`Defect`, `Vocab` types and the RDF modules leave by the RDF decision, not by this design.

## 3. The eight scenarios, before and after

"Names" counts how often the declared name is written. TypeScript forces two for a class (the class and `Self`) and
one for a const.

| # | Before (today's API, research 01 and 07) | After (`tokens`) | Names before -> after |
| --- | --- | --- | --- |
| 1 | `class Shelf extends S.Opaque<Shelf, B>()(S.Struct({...}).pipe($I.annoteSchema("Shelf", { description })))`, plus `const $I = $XId.create("Shelf")` in the file | `class Shelf extends S.Opaque<Shelf, B>()(S.Struct({...}).pipe($I.annotate("Shelf", { description })))` | 3 -> 3 (and the file's `create` line goes) |
| 2 | `class Count extends S.Class<Count, B>($I\`Count\`)(fields, $I.annote("Count", { description }))`; `.extend<Checked>($I\`Checked\`)(fields, $I.annote("Checked", {...}))` | `class Count extends S.Class<Count, B>($I.id("Count"))(fields, { description })`; `Count.extend<CheckedCount>($I.id("CheckedCount"))(fields, { description })` | 4 -> 3 each |
| 3 | `class ShelfMissing extends S.TaggedError<ShelfMissing, B>($I\`ShelfMissing\`)("ShelfMissing", fields, $I.annoteError<ShelfMissing>("ShelfMissing", { description }))` | `class ShelfMissing extends S.TaggedError<ShelfMissing, B>($I.id("ShelfMissing"))("ShelfMissing", fields, { description })` | 6 -> 4 |
| 4 | `class Shelves extends Context.Service<Shelves, Shape>()($I\`Shelves\`)`; `Context.Reference<boolean>($I\`Verbose\`, ...)`; `HttpApiMiddleware.Service<StoreOnly>()($I\`StoreOnly\`, ...)` | the same with `$I.id("...")` | 3 -> 3, 2 -> 2, 3 -> 3 |
| 5 | `S.String.pipe(S.brand("ShelfCode"), $I.annoteSchema("ShelfCode", {...}))`; `LiteralKit([...]).pipe($I.annoteSchema("Zone", {...}))`; `S.Union([...]).pipe(S.toTaggedUnion("_tag"), $I.annoteSchema("Stock", {...}))`; recursive class as in 2 | `$I.annotate` in the same place; the recursive `Place` is scenario 2's form; the recursive non-class `Thread` is `$I.annotate(S.Struct({...}), "Thread", {...})` data-first | 2 -> 2; recursive class 4 -> 3 |
| 6 | `S.makeFilter(isNotNegative, $I.annote("NotNegative", {...}))`; `identifier: $I.make("InstantYear")` written into a record by hand | `S.makeFilter(pred, $I.annotation("NotNegative", {...}))`, `S.isPattern(re, $I.annotation("ShelfCodeForm", {...}))` | 2 -> 2 (the const and the name) |
| 7 | `class OneCounted extends Domain.Event("OneCounted", fields, { description })` (no composer anywhere, research 03) | `class OneCounted extends Domain.Event("OneCounted", fields, $I.annotation("OneCounted", { description }))`; the same for `Rejection`, `Command`, `Aggregate` | 2 -> 3 |
| 8 | a factory typed `IdentityComposer<string>` (20 members) | `makeLimit(identity: Identity.Composer, name, max)`, dual; `makeLimit($I, "ShelfLimit", 12)` | 2 -> 2 |

What the scenarios write beyond the two TypeScript forces, and the agreement a law checks for each:

- **`S.Class`, `.extend`, `S.Error`, services, middleware (3):** the `$I.id` literal equals the class name.
- **`S.TaggedError`, `S.TaggedClass` (4):** the `$I.id` literal and the tag literal both equal the class name. The
  tag cannot go: `_tag` is the literal type Effect reads for `catchTag`. The identifier argument could go (Effect
  defaults it to the tag), but then the identifier is the bare tag, which collides across packages: two classes with
  one identifier accept each other's instances (research 07, run). So it stays, and the law checks three equal strings.
- **`S.Opaque` (3):** the `$I.annotate` literal equals the class name.
- **Blocks (3, against 1 forced by TypeScript and 1 by the prover):** the `$I.annotation` literal equals the block's
  own literal name, and the class name equals it too.

## 4. Migration as codemod rules

Each rule is a syntactic rewrite, done file by file with oxc and a text patch.

| Rule | From | To | Mechanical? |
| --- | --- | --- | --- |
| M1 | `src/internal/identity.ts` with either root flavour | `import * as Identity from "@beep/identity/Identity"` and `export const $I = Identity.make("<name from package.json>")` | yes (18 files); new file in `@beep/repo-cli` and the 9 packages without one |
| M2 | `import { $XId } from "<rel>/internal/identity.ts"` and `const $I = $XId.create("...")` | `import { $I } from "<rel>/internal/identity.ts"`, the `create` line deleted | yes (406); the 14 inline chains `$XId.create("S").annoteSchema(...)` become `$I.annotate(...)` |
| M3 | `` $I`X` `` and `$I.make("X")` | `$I.id("X")` | yes (179) |
| M4 | `$I.annoteSchema("X", r)` | `$I.annotate("X", r)` | yes (1,284) |
| M5 | `S.Class<..>(ID)(f, $I.annote("X", r))`, `S.TaggedError<..>(ID)(tag, f, $I.annote(...)` or `$I.annoteError<..>("X", r))` | `r` in place of the call; `ID` becomes `$I.id("X")`, added where absent (15 + 5 with no identifier argument) | yes where `ID`, `"X"`, the tag and the class name agree (all 192 composer classes today) |
| M6 | `$I.annote("X", r)` in `S.makeFilter` / `S.refine` | `$I.annotation("X", r)` | yes (8) |
| M7 | `$I.annoteKey("P.k", r)` | `S.annotateKey(r)` | yes (17) |
| M8 | `S.TaggedError<C, B>()("C", f, r?)` with no identifier | `S.TaggedError<C, B>($I.id("C"))("C", f, r ?? { description: <hole> })` | the id yes (48 + 23); a missing description no |
| M9 | `Context.Service<C, Shape>()("<literal key>")` | `Context.Service<C, Shape>()($I.id("C"))` | yes (60), but the key's value changes from the path formula to `<package>/C` |
| M10 | a block's last argument `{ description, ... }` | `$I.annotation("<the block's literal name>", { ... })` | yes (106) |

What the codemod cannot do, from today's sites:

- The 18 `annoteSchema` names that differ on purpose from their const (`const Profile` named `AssertionsProfile`):
  the law wants them equal, so each is renamed one way or the other by a person.
- The 14 leaf names declared in two files of one package (13 in the CLI, `RowOutcome` in catalog/contract), which
  collide once the module segment is gone: a person picks the new names.
- The 2 `annoteSchema` calls inside arrow functions with no binding: they become factory calls (scenario 8) or keep a
  name the law cannot tie to a const.
- The 4 tagged errors whose identifier argument names something other than the tag.
- A description that does not exist yet (M8, every bare tagged error without a record, every service without one):
  the codemod can leave the hole, only a person can write the sentence.
- Every place that hard-codes the old strings or method names: the OpenAPI component rule
  (`apps/inventory/src/api/v1/Document.rules.ts`), about 40 test lines expecting `@beep/inventory/...`, the laws that
  match `annoteSchema` (`shapesCode.ts`, `SchemaIdiomHints.rules.ts`, `ShapeRules.check.ts`) and the `create-package`
  generator.

## 5. What a law matches, form by form

All matches are on the syntax tree (oxc), per file, then one pass per package for uniqueness. `$I` is the binding
imported from the package's own `internal/identity.ts`; the law resolves that import, nothing else.

| Form | Pattern | Agreement checked |
| --- | --- | --- |
| Root | `src/internal/identity.ts`: `export const $I = Identity.make(<StringLiteral>)` and nothing else exported | literal === `package.json` `name` |
| Schema class | `class C extends S.(Class\|Error)<C, ...>(<$I.id(L)>)(<fields>, <ObjectExpression>)` | `L === C`; the record has `description`, has no `identifier` |
| Tagged class | `class C extends S.(TaggedClass\|TaggedError)<C, ...>(<$I.id(L)>)(<StringLiteral T>, <fields>, <ObjectExpression>)` | `L === C && T === C`; record as above |
| Subclass | `class C extends <Ident>.extend<C, ...>(<$I.id(L)>)(...)` | `L === C` |
| Opaque class | `class C extends S.Opaque<C, ...>()(<E>)` where `E` is `X.pipe(..., $I.annotate(L, <Object>))` (the last pipe argument) or `$I.annotate(X, L, <Object>)` | `L === C` |
| Top-level schema | `const N = <E>` at module scope where `E` is a call chain rooted at the `effect/Schema` namespace or a schema maker the law lists (`LiteralKit`), ending in `.pipe(..., $I.annotate(L, ...))`, or `E` is `$I.annotate(X, L, ...)` | `L === N` |
| Service, middleware | `class C extends (Context.Service\|HttpApiMiddleware.Service\|RpcMiddleware.Service)<C, ...>()(<$I.id(L)>, ...)` | `L === C`; a string literal key is refused |
| Reference | `const N = Context.Reference<...>(<$I.id(L)>, ...)` | `L === N` |
| Check | `const n = S.(makeFilter\|isPattern\|...)(..., $I.annotation(L, <Object>))` | `L === n` with its first letter in capitals (`notNegative` names `NotNegative`) |
| Block | a call of a library maker as `blocksCode.ts` finds it, `Domain.K(<StringLiteral B>, <def>, $I.annotation(L, <Object>))`, in `class C extends ...` | `L === B && C === B`; Decision: `L` equals its command class's name; Relation and RequestContext take no annotation |
| Factory | `const N = f($I, <StringLiteral L>, ...)` (a call whose argument list starts with the package's `$I` and a literal) | `L === N` |
| Refused | `.annotate($I.annotation(...))` on a schema (loses a tagged union's statics), `$I.id`/`$I.annotate` with a non-literal name outside a factory body, an inline `identifier:` key anywhere | — |
| Uniqueness | every `L` above, per package | declared once |

`identity:fix` can write: M1 to M10, the missing `$I.id(C)` from the class name, `$I.annotate(N, ...)` from the const
name, and `$I.annotation(B, ...)` from the block's name. It cannot write a description.

## 6. What the checks printed

Effect language service evidence, from deliberately wrong lines run through `bun run scratch:check` (the lines were
then removed; the printed text is kept here):

```text
wrong.ts(6,40): error TS377046: The `Self` type parameter for this class should be `WrongSelf`. effect(classSelfMismatch)
wrong.ts(7,45): error TS377046: The `Self` type parameter for this class should be `WrongErr`. effect(classSelfMismatch)
wrong.ts(8,38): error TS377141: Add `{ readonly brand: unique symbol }` as the second type argument. ... effect(schemaClassMissingBrand)
wrong.ts(10,51): error TS377046: The `Self` type parameter for this class should be `WrongService`. effect(classSelfMismatch)
wrong.ts(12,70): error TS377049: This key does not match the deterministic key for this declaration. The expected key is `@inventory/scratchpad/experiments/identity/candidates/tokens/wrong/LiteralKey`. effect(deterministicKeys)
wrong.ts(13,96): error TS377045: Identifier 'TagEqualsId' is redundant since it equals the _tag value. effect(redundantSchemaTagIdentifier)
```

- (a) **`classSelfMismatch` still fires** with `$I.id(...)` as the identifier, on `S.Class` (line 6), `S.TaggedError`
  (line 7) and `Context.Service` (line 10): the constructors are Effect's, so the rule sees them.
- (b) **Nothing fires for a service key from `$I.id`**, even one that names something else
  (`class MismatchedKey extends Context.Service<MismatchedKey, Shape>()($I.id("SomethingElse"))`, line 11, printed
  nothing). `deterministicKeys` reads only string literals; a literal key is still checked against the path formula
  (line 12). So the identity law owns the agreement, and must refuse literal keys, or `deterministicKeys` would push
  them to a formula the decisions rejected. `redundantSchemaTagIdentifier` reads only a literal equal to the tag
  (line 13); `$I.id(...)` never equals the tag, so it stays quiet for every tagged form here.
- `schemaClassMissingBrand` still fires (line 8). An `.extend` with a second brand fails the type-check
  (`TS2509 ... property 'brand' has conflicting types`), so a subclass takes no brand of its own.
- The test file met the whole Effect profile as well (it first printed `effectFnOpportunity`, `yieldInCallArgument`,
  `preferEffectRecord`, `schemaSync`; each was fixed in the test, none was about the composer).

Recursion: four variants were type-checked and none tripped TS2310 under the repository's tsgo: the pipe form of
`$I.annotate` over a struct as the base of a recursive `S.Class`, the record form `.annotate($I.annotation(...))`, a
plain record with `S.annotateKey` on the recursive field, and the data-first `$I.annotate(field, ...)` on the
recursive field. A recursive branded `S.Opaque` (`S.suspend((): S.Codec<Place, Place.Encoded> => Place)`) fails
with or without the composer (`Property 'brand' is missing ... ["Rebuild"].make(...)`): Effect's typing, so the
recursive class in scenario 5 is an `S.Class`, and the recursive non-class `Thread` is annotated data-first.

Statics: Effect's own `.annotate` keeps a `LiteralKit`'s statics (its `Rebuild` is a `LiteralKit`) but drops a
tagged union's `cases` and `match` (run with bun: `cases: false match: false`). `$I.annotate` keeps them (test 5).

The final runs, last lines:

```text
$ cd scratchpad && bunx vitest run experiments/identity/candidates/tokens
 Test Files  1 passed (1)
      Tests  12 passed (12)

$ bun run scratch:check
scratch:check OK  1 experiment, none with an install of its own; 0 dependencies accounted for
scratch:check OK  the scratchpad's configuration and 1 experiment pass the type-checker and the Effect diagnostics
```

(Earlier runs exited 1 on other candidates' half-written folders, `candidates/free/` and `candidates/names/`; no line
ever named `candidates/tokens` once the deliberate lines were removed.)

## 7. Known weaknesses and open choices

Weaknesses, stated plainly:

- **A tagged error still writes its name four times**, a class and a block three. The design removes only the
  repetitions inside the composer's own calls (the `annoteError<X>("X")` pair, the class record's name); what is left
  is three or four equal literals a law must hold together. It is trivially checkable (string equality at fixed
  positions), but it is still typing.
- **Two shapes of the annotator.** Pipe (`.pipe($I.annotate("X", r))`) and data-first (`$I.annotate(E, "X", r)`), plus
  the record (`$I.annotation`) for checks and blocks. The law accepts the first two in the positions above and refuses
  the record on a schema's `.annotate`.
- **`annotation(extras)(name)`** exists only because the dual law asks every two-value member for a data-last form.
  Nobody should write it.
- **A name passed through a generic does not re-check.** Handing `N & Name<N>` on to `annotate` asks the checker to
  prove `Name<N & Name<N>>`, which it cannot; a factory's body takes the name as `string` (scenario 8). The callers'
  literal is still checked by the factory's signature, and the law reads it.
- **`Name` and `PackageName` refuse only what can never be valid.** A name in small letters or with spaces compiles;
  so does any `string`. Nothing is checked at run time (the package never throws): the law is the real check.
- **No `title`.** Today every composer record carries `title: "<Name>"`; Effect sets none by default. JSON Schema
  output loses that title, and OpenAPI component names come from the identifier (`_inventory_probe_X...`), which the
  app's component rule already shortens to the last part.
- **Effect widens some keys to `string`.** `Context.Reference` and `HttpApiMiddleware.Service` type their static key
  as `string` whatever the argument (types test); only `Context.Service` keeps the literal.
- **The block record's `identifier` is untyped on the block.** `Domain.Annotations` has no `identifier` key; the
  record passes as a non-fresh object. It reaches the schema only on `Event` and `Rejection`, where it renames the
  schema's identifier (and an OpenAPI component, if `toHttpApi` is ever used; it is not today).
- **One export name, `$I`, in every package.** Easy for a law, but an import of another package's `$I` reads the same
  as one's own; the law must check the import path.
- **`makeLimit`-style factories must be dual** (`missingPipeableSignature` is at error in the profile), which makes the
  factory's own declaration longer than the thing it builds.

Open choices:

1. Should tagged errors keep the path identifier argument (four names) or rely on the tag (three names, a bare
   identifier that collides across packages)? This design keeps the argument.
2. `title`: add `title: name` to the records `annotation` and `annotate` make (and so to nothing a class writes), or
   leave Effect's default of none, as here.
3. Should a block's record carry an identifier at all? Only `Event` and `Rejection` hand it to a schema; for the
   other thirteen kinds it is a label nobody reads, kept so every block annotation looks the same to the law.
4. Augment `@alchemy.run/domain`'s `Annotations` with `identifier?: string`, so it is typed and readable as
   `X.annotations.identifier`. Not done here: an augmentation is program-wide and the other candidates share this
   type-check.
5. `$I` in every package, or `$<Package>Id`.
6. A required `description` (chosen here: all 1,458 composer annotations already pass one) or optional, with a law.
7. The module's path in the package: `@beep/identity/Identity` is assumed by the codemod above.
