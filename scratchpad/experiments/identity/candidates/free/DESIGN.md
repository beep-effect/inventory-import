# Candidate `free`: two verbs, no wrappers, the law owns agreement

## The principle

**The API computes only what a computation must compute, the `<package>/` prefix, and returns exactly the argument
Effect's (or the domain library's) own constructor already takes: a string where it takes a string, a record where it
takes a record. It never wraps a constructor, a schema or a pipe. Everything that is agreement between literals the
reader can see (class name, tag, block name, const name, order of steps, one declaration per package) is the law's,
checked from syntax and written by `identity:fix`.**

Applied consistently, this decides every case below:

- A class needs a string (its identifier argument) and its record needs only words, because Effect 4.2.0 already
  writes the argument into the AST. So a class takes `$I.id("Name")` and a **plain** `{ description }`. No verb for
  class records.
- A non-class schema, a check and a domain block need a record holding the identifier. So `$I.named("Name", { ... })`,
  passed to Effect's own `.annotate(...)`, `S.annotate(...)`, `S.isPattern(...)`, `S.makeFilter(...)`, or the block's
  last argument. No pipeable annotator of ours, so no statics machinery of ours (`schemaStatics.ts` goes).
- A struct key needs no name (Effect's `Annotations.Key` has no `identifier`, and nothing in this repository reads
  the composer's key identifier or title). So no verb for keys: `S.annotateKey({ description })`.
- The name typed twice or four times is not removed by a maker that hides `S.TaggedError` behind `$I.TaggedError`.
  TypeScript cannot see a class's name from inside its `extends`, so any "say it once" form is a wrapper. This
  candidate refuses wrappers and makes every remaining repetition a law check with an autofix, which starts green: all
  192 classes using the composer today already agree (research 01, section 5).

## 1. The surface

`Identity.ts`, 186 lines, imported as `import * as Identity from "@beep/identity/Identity"` once per package (in
`src/internal/identity.ts`); every other file imports only `$I`.

| Member | Signature | Why it exists |
| --- | --- | --- |
| `make` | `<const P extends string>(packageName: P & Refuse<PackageNameProblem<P>>) => Composer<P>` | The one root per package, from the literal `package.json` gives; refuses a non-npm name or a widened `string` at compile time. |
| `Composer<P>["packageName"]` | `P` | What the law (and a test) compares with `package.json`; the only getter kept. |
| `Composer<P>["id"]` | `<const N extends string>(name: Name<N>) => Identifier<P, N>` | The string every class and service constructor takes, with its literal type kept (so `Context.Service`'s `key` is `"@inventory/probe/Suppliers"`). |
| `Composer<P>["named"]` | `{ <const Ann extends Described>(annotations: Ann): <const N extends string>(name: Name<N>) => Named<P, N, Ann>; <const N extends string, const Ann extends Described>(name: Name<N>, annotations: Ann): Named<P, N, Ann> }` | The record for everything that is not a class: `{ ...annotations, identifier }`. `dual`, name first, because the house law makes every function of two values dual. |
| `nameOf` | `(identifier: string) => string` | The last segment, for readers that show a person a short name (the OpenAPI component rule in `apps/inventory/src/api/v1/Document.rules.ts` recovers it by hand today). |
| `Identifier<P, N>` | `` `${P}/${N}` `` | The one format. |
| `Name<N>` | `N & Refuse<NameProblem<N>>` | How a factory types a name parameter so it meets the same rule as a name written at a call. |
| `Annotation` | `{ readonly identifier: Identifier; readonly description: string }` | The smallest thing a factory needs when one name is enough (scenario 8). |
| `Composer<P>` | `{ packageName; id; named }` | The type of `$I`; also what a factory that mints several names takes. |
| `Named<P, N, Ann>` | `Omit<Ann, "identifier"> & { readonly identifier: Identifier<P, N> }` | `named`'s result: the caller's keys keep their types (`examples`, `httpApiStatus`, spreads of `aboutClass`). |
| `Described` | `{ readonly description: string; readonly identifier?: never }` | Description required (all 1,458 annotation calls have one); an own `identifier` refused. |
| `PackageNameProblem<P>`, `NameProblem<N>`, `Refuse<Problem>` | type-level | The reason for a refusal, printed by the compiler in the argument's error (`{ "identity: refused": "identity: a name is one segment, with no /" }`). |

Run time: `make` returns a plain object, `id` is a template string, `named` a spread, `nameOf` is
`A.lastNonEmpty(Str.split(identifier, "/"))`. Nothing throws, nothing validates at run time (the types and the law
already have), no `Map`/`Set`, no assertion anywhere in `Identity.ts`.

## 2. What was removed, and where each caller goes

Of today's members (research 01, section 3), eight have callers:

| Today | Sites | Goes to |
| --- | --- | --- |
| template tag `` $I`X` `` | 171 | `$I.id("X")` |
| `create(segment)` | 420 | deleted with no replacement: every file imports the package's `$I` (decision: package and name, nothing between) |
| `compose(...).$XId` | 23 | `Identity.make("<package.json name>")` in the 18 `identity.ts` files |
| `make(x)` | 8 | `$I.id("x")`; the kernel's `identifier: $I.make("InstantYear")` inside a check record becomes `$I.named("InstantYear", { ...rest })` |
| `annote(name, x)` | 92 | in `S.Class` (59) and `S.TaggedError` (25): the plain record `x`, name dropped (the class's id argument already names it); in `S.makeFilter` (6) and `S.refine` (2): `$I.named(name, x)` |
| `annoteSchema(name, x)` | 1,284 | `.annotate($I.named(name, x))` when it is the pipe's only step, else `S.annotate($I.named(name, x))` in the same place in the pipe; after `S.toTaggedUnion` it moves before it (67 sites) |
| `annoteError<E>(name, x)` | 65 | the plain record `x`; where the class had no id argument (5), `$I.id(tag)` is added |
| `annoteKey("P.k", x)` (string overload) | 17 | `S.annotateKey(x)`: nothing reads a key's identifier or title (`rg` over `form` and `access/web`) |

The fourteen with no caller go with no replacement: `annoteClass`, `annoteHttp`, the generic `annoteKey<Parent>()`,
`class`, both `key` overloads, `rebase`, `string()`, `symbol()`, the getters `identifier` (its one use becomes
`packageName`), `value`, `iri`, `curie`, `slug`, `vocabRegistry`, and calling a composer as a function. `schemaId`
and `title` are no longer written into any record (see section 7 for `title`). `Curie`/`VocabShape` and `defect` move
as decision "the RDF half is dropped" says.

## 3. The eight scenarios, before and after

"Writes" counts how often the name is typed, including the two TypeScript forces (class name and `Self`). Today's
forms are quoted from research 01 and 07; today also costs every file one `const $I = $XId.create("Seg")` line, not
counted below.

| # | Before (today) | After (this candidate) | Writes |
| --- | --- | --- | --- |
| 1 | `class Supplier extends S.Opaque<Supplier, B>()(S.Struct({...}).pipe($I.annoteSchema("Supplier", { description })))` | `class Supplier extends S.Opaque<Supplier, B>()(S.Struct({...}).annotate($I.named("Supplier", { description })))` | 3 → 3 |
| 2 | ``class Item extends S.Class<Item, B>($I`Item`)(fields, $I.annote("Item", { description }))`` | `class Item extends S.Class<Item, B>($I.id("Item"))(fields, { description })`; subclass `Item.extend<PricedItem, B>($I.id("PricedItem"))(fields, { description })` | 4 → 3 |
| 3 | ``class E extends S.TaggedError<E, B>($I`E`)("E", fields, $I.annoteError<E>("E", { description }))`` | `class E extends S.TaggedError<E, B>($I.id("E"))("E", fields, { description })` | 6 → 4 |
| 4 | ``class S extends Context.Service<S, Shape>()($I`S`)``; ``Context.Reference($I`K`, ...)``; ``HttpApiMiddleware.Service<G>()($I`G`, ...)`` | `Context.Service<S, Shape>()($I.id("S"))`; `const K = Context.Reference<T>($I.id("K"), ...)`; `HttpApiMiddleware.Service<G>()($I.id("G"), ...)` | 3 → 3; 2 → 2; 3 → 3 |
| 5a | `const Sku = S.NonEmptyString.pipe(S.brand("Sku"), $I.annoteSchema("Sku", {...}))` | `const Sku = S.NonEmptyString.pipe(S.brand("Sku")).annotate($I.named("Sku", {...}))` | 3 → 3 (the brand is a type-only name) |
| 5b | `const Unit = LiteralKit([...]).pipe($I.annoteSchema("Unit", {...}))` | `const Unit = LiteralKit([...]).annotate($I.named("Unit", {...}))`: the kit's `Rebuild` is the kit, so `Enum`, `is`, `match` survive with no help | 2 → 2 |
| 5c | `S.Union([...]).pipe(S.toTaggedUnion("_tag"), $I.annoteSchema("Payment", {...}))` (statics carried by `schemaStatics.preserve`) | `S.Union([...]).annotate($I.named("Payment", {...})).pipe(S.toTaggedUnion("_tag"))`: `toTaggedUnion` adds its statics to the schema it is given and leaves the AST alone | 2 → 2 |
| 5d | a recursive class whose field is ``S.suspend(...).pipe($I.annoteKey("Node.parent", {...}))`` trips TS2310 | the field takes `S.annotateKey({...})`, the class `$I.id("Category")` and a plain record: compiles (section 6) | 4 → 3 |
| 6 | `const xmlSafe = S.makeFilter(isXmlSafe, $I.annote("XmlSafe", {...}))` | `const isSkuShaped = S.isPattern(re, $I.named("SkuShaped", { description, expected }))`; `S.makeFilter(f, $I.named("Whole", {...}))` | 2 → 2 |
| 7 | `class Counted extends Domain.Event("Counted", fields, { description })` (no composer) | `class Counted extends Domain.Event("Counted", fields, $I.named("Counted", { description }))`; the same for `Rejection`, `Command`, `Aggregate`, `Model` | 2 → 3 |
| 8 | the factory takes `IdentityComposer<string>` (20 members) | `pageOf(row, annotation: Identity.Annotation)`, called `Supplier.pipe(pageOf($I.named("SupplierPage", {...})))`; a factory minting its own names takes `Identity.Composer<P>` (3 members) and a `Identity.Name<N>` | n/a |

Scenario 7 gets one write worse, on purpose: a block's name must stay the library's inline literal (the prover finds
blocks that way), so the record cannot take it from there, and decision 4 asks the record to carry the composer's
name. What it buys: an Event's and a Rejection's record reaches `Schema.TaggedClass`/`TaggedError`, so their AST
identifier becomes `@inventory/probe/Counted` instead of the bare, collision-prone tag (tested). Nothing stored
changes: the tag, the aggregate name and the encoded event are the same. No augmentation of the library's
`Annotations` is needed or made: `named`'s result is not a fresh object literal, it shares `description` with
`Annotations`, and adding `identifier` to the library's interface would make the identity package depend on
`@alchemy.run/domain` for a key the library never reads.

## 4. Migration as codemod rules

Each rule is syntactic, run per file after `src/internal/identity.ts` is rewritten. `$X` is any binding today's
`identity.ts` exports; `$I` is what the file imports afterwards.

| # | Old form | New form | Mechanical? |
| --- | --- | --- | --- |
| M1 | `export const $XId = Id.make("inventory")...compose(..).$YId` or `$I.compose("csv").$CsvId` | `export const $I = Identity.make("<name from package.json>")` | yes |
| M2 | `const $I = $XId.create("Seg")` | deleted; `import { $I } from "<relative>/internal/identity.ts"` | yes |
| M3 | `` $I`N` `` | `$I.id("N")` | yes |
| M4 | `S.Class<..>(id)(fields, $I.annote("N", x))` | `S.Class<..>(id)(fields, x)` | yes (name equals class name at all 59) |
| M5 | `S.TaggedError<..>(id?)(tag, fields, $I.annoteError<..>("N", x) \| $I.annote("N", x))` | `S.TaggedError<..>($I.id(tag))(tag, fields, x)` | yes |
| M6 | `<expr>.pipe($I.annoteSchema("N", x))` (only step) | `<expr>.annotate($I.named("N", x))` | yes |
| M7 | `<expr>.pipe(a, ..., $I.annoteSchema("N", x), ...)` | `S.annotate($I.named("N", x))` in the same position | yes |
| M8 | `.pipe(..., S.toTaggedUnion(t), $I.annoteSchema("N", x))` | `.pipe(..., S.annotate($I.named("N", x)), S.toTaggedUnion(t))` | yes when both are in one pipe (67 found so); a `toTaggedUnion` in an earlier statement needs a person |
| M9 | `S.makeFilter(f, $I.annote("N", x))`, `S.refine(.., $I.annote(..))`, `identifier: $I.make("N")` in a check record | `$I.named("N", x)` | yes |
| M10 | `$I.annoteKey("P.k", x)` | `S.annotateKey(x)` | yes |
| M11 | `$I.make("N")` elsewhere | `$I.id("N")` | yes |
| M12 | `Context.Service<..>()("@inventory/..../N")` (61 literal keys), `Context.Reference("...")` | `$I.id("<class or const name>")` | yes |
| M13 | `Domain.<Kind>("N", def, { description, ... })` (106 blocks) | `Domain.<Kind>("N", def, $I.named("N", { description, ... }))` | yes, except the 4 `Domain.Decision` (no literal name) |
| M14 | `S.TaggedError<..>()(tag, fields)` with no record (48) | `$I.id(tag)` added mechanically; the `{ description }` needs words | no: a person writes 48 descriptions |

What the codemod cannot do among today's 2,080 composer sites, by the research's counts: the 18 `annoteSchema` calls
whose name differs from the const they annotate on purpose, and the 2 in arrow functions (the law refuses the
disagreement, so a person picks the const name or the identifier); and the names that collide once the module
segment goes (14 leaf names declared in more than one file of their package: 13 in the CLI, `RowOutcome` in
catalog/contract), where at least one of each pair is renamed by hand. That is about 34 sites. Outside the composer:
the 48 descriptions (M14), the 4 decisions, the OpenAPI rule in `Document.rules.ts` (to `Identity.nameOf`), the
three law modules that match `annoteSchema` by name, `create-package`'s generator, and about 40 test lines asserting
`@beep/inventory/...` strings (mechanical text, but a person should read each).

## 5. What the law matches

All patterns are on the oxc syntax tree; "`$I`" means a binding imported from the package's own
`src/internal/identity.ts` (resolved by the import's path, never by the spelling `$I`). Every rule is per file except
R7.

| Rule | Pattern | Agreement checked | Autofix |
| --- | --- | --- | --- |
| R0 root | `src/internal/identity.ts` holds `export const $I = Identity.make(<StringLiteral>)` and nothing else exported | the literal equals `package.json` `name`; every owned workspace with a schema, service or block has the file | writes the file |
| R1 schema class | `class C extends <S>.(Class\|TaggedClass\|Error\|TaggedError)<..>(A)(..)`, `class C extends X.extend<..>(A)(..)`, `Model.Class<..>(A)` | `A` is `$I.id(<StringLiteral L>)`, `L === C`; for tagged forms the tag literal `=== C`; the last argument is an `ObjectExpression` with a string-literal `description` and no `identifier` key | writes `A`, writes the tag, strips a `$I.named`/`annote` record to its keys |
| R2 opaque | `class C extends S.Opaque<..>()(E)` | `E`'s outermost step is `.annotate($I.named(L, {..}))` or `.pipe(..., S.annotate($I.named(L, {..})))`, `L === C` | rewrites today's `annoteSchema` |
| R3 service | `class C extends (Context.Service\|HttpApiMiddleware.Service\|RpcMiddleware.Service)<..>()(A, ..)`; `const K = Context.Reference<..>(A, ..)` | `A` is `$I.id(L)`, `L === C` (or `K`); a string-literal `A` is refused | writes `A` |
| R4 top-level schema | a module-scope `const K = E` whose spine (the chain of `.pipe`, `.annotate`, `.check` calls from the outermost back to its root) roots at `S.<x>` or `LiteralKit(...)` or another schema const | the spine holds exactly one `$I.named(L, ..)`, as `.annotate(..)` or as `S.annotate(..)` in a `.pipe`, with `L === K`; nothing after it but `S.toTaggedUnion(..)` (a `.check` after it would take the identifier: tested) | writes or moves the annotation |
| R5 check | `S.makeFilter(f, A)`, `S.isPattern(re, A)`, `S.makeFilterGroup(cs, A)`, `S.refine(.., A)` | `A` is `$I.named(L, {..})`; bound to `const K`: `L` is `K` without a leading `is`, capitalised (`isSkuShaped` names `SkuShaped`) | writes `A` |
| R6 domain block | a call of a maker `@alchemy.run/domain` exports (the block-files law's own finder, `blocksCode.ts`) with a `StringLiteral` first argument `L` | the last argument is `$I.named(L, { description: <StringLiteral>, .. })`; `Decision` is held to `$I.named(<StringLiteral>, ..)` only | wraps a bare record |
| R7 uniqueness | every `L` of every `$I.id(L)` and `$I.named(L, ..)` in the package | each `L` once per package | none: a person renames |
| R8 literal | the first argument of `$I.id` and `$I.named` | a `StringLiteral`, except inside a function whose parameter is typed `Identity.Name<..>`; each call of such a function then passes a `StringLiteral`, counted by R7 as a declaration | none |

The language service is left as it is: `deterministicKeys` reads only string literals, so it never sees `$I.id(...)`
and cannot disagree with it, while R3 refuses a literal key. It could not own these keys anyway: its
`package-identifier` pattern is `<package>/<file name>[/<ClassName>]` (read in the tsgo source,
`internal/keybuilder/keybuilder.go`, `CreateString`), not `<package>/<ClassName>`, so the decision record's sentence
that the pattern "holds a literal key to the same formula" is not right unless a file is named after its class.

## 6. What the checks printed

Tests, from `scratchpad/`, `bunx vitest run experiments/identity/candidates/free`:

```text
 Test Files  1 passed (1)
      Tests  19 passed (19)
```

`bun run scratch:check` (last run, every folder): no line names `candidates/free`, and

```text
scratch:check OK  1 experiment, none with an install of its own; 0 dependencies accounted for
scratch:check OK  the scratchpad's configuration and 1 experiment pass the type-checker and the Effect diagnostics
```

Diagnostics evidence (`diagnostics.probe.ts`). Three wrong declarations were written, the check read, and they were
removed, because `@ts-expect-error` does not silence an Effect diagnostic (tried: the errors stayed and no unused
directive was reported):

```text
diagnostics.probe.ts(16,40): error TS377046: The `Self` type parameter for this class should be `WrongSelf`. effect(classSelfMismatch)
diagnostics.probe.ts(23,51): error TS377046: The `Self` type parameter for this class should be `WrongService`. effect(classSelfMismatch)
diagnostics.probe.ts(33,3): error TS377049: This key does not match the deterministic key for this declaration. The expected key is `@inventory/scratchpad/experiments/identity/candidates/free/diagnostics.probe/LiteralService`. effect(deterministicKeys)
```

So (a) `classSelfMismatch` still reports a wrong `Self` on an `S.Class` named by `$I.id` and on a `Context.Service`
keyed by it; (b) nothing reports a service key from `$I.id("SomethingElse")` on class `Misnamed` (kept in the file:
it compiles silently, which is R3's job); (c) a literal key in our format is refused by `deterministicKeys`.

Recursion evidence (`recursion.probe.ts`, all compiling): an `S.Class` with a recursive field and a plain record; an
`S.Class` over a struct annotated with `.annotate({..})`; the same through a generic pipe annotator; today's real
`annoteSchema` in the pipe; and a recursive field `S.suspend((): S.Codec<..> => NodeF).pipe(S.annotateKey({..}))`.
The one written and removed, today's key verb on the same field (printed while the file was still named `zz-probe.ts`):

```text
zz-probe.ts(63,14): error TS2310: Type 'NodeG2' recursively references itself as a base type.
zz-probe.ts(63,14): error TS2506: 'NodeG2' is referenced directly or indirectly in its own base expression.
```

So the TS2310 is the composer's generic key annotator, not the pipe form: with no key verb, it cannot happen. (A
thunk with no return type trips TS2506 with any annotator, Effect's included; a branded `S.Opaque` cannot be the
`S.Codec` its own `S.suspend` returns, whatever names it, which is why scenario 5d is an `S.Class`.)

## 7. Weaknesses and open choices

Weaknesses, plainly:

- **A tagged error still writes its name four times** (class, `Self`, `$I.id`, tag). Nothing short of a wrapper
  removes the id or the tag; this candidate pays that and has the law check it.
- **Domain blocks get one write worse** (section 3).
- **Order is a law rule the types cannot hold.** `.annotate($I.named(..)).check(..)` compiles and loses the identifier
  (tested); R4 must refuse it. The tagged-union reorder (M8) is the same kind of rule.
- **The data-last `named(annotations)(name)` exists only for the dual law**; nobody will write it.
- **`named`'s records are not fresh**, so a misspelt extra key (`exmples`) passes into a domain block's or a check's
  record without the excess-property check a literal gets. The required `description` and refused `identifier` are
  the only keys held.
- **R4 recognises a schema const by its spine's root** (`S.x`, `LiteralKit(..)`, another schema const). A schema built
  by a helper of our own (`pageOf(...)`) is found only if the helper is listed or its result is piped through
  `.annotate($I.named(..))` at the call.
- **A factory's name is checked at its calls, not inside it** (R8). The preferred factory takes an `Identity.Annotation`
  made at the call, which keeps the literal where the law reads it.
- **`Context.Reference`'s key is typed `string`** (Effect's signature), so only the service class keeps the literal.

Open choices, each with what it decides:

- **`title`.** Today every composer record writes `title: Name`; this one writes none (Effect has no default). JSON
  Schema and OpenAPI output lose their `title`s. Alternative: `named` adds `title: N`, but class records (plain) would
  then differ from non-class ones unless the law also asks for a `title` there.
- **Test files.** Does R7's per-package uniqueness include `test/`? Including it makes a fixture named like a source
  class a finding; excluding it lets a test mint a duplicate identifier (and `S.is` accepts either class's instances
  across a duplicate, research 07).
- **The composer's name.** `$I` in every package (the law then needs no lookup and grep finds every site) or a name
  per package (`$KernelId`). This candidate assumes `$I`.
- **Check names.** R5's "drop a leading `is`" rule, or `L === K` exactly (`"isSkuShaped"` in messages), or no
  agreement for checks at all.
- **The brand.** `S.brand("Sku")` is a third, type-only write; the law could hold it to the const name too.
- **Literal-only alternative.** The principle would also allow no `$I.id` at all: classes and services with literal
  `"@inventory/probe/Item"` arguments that the law (not `deterministicKeys`, see section 5) checks and writes. It
  removes a call per class and keeps the literal type for free, but decision 4 asks every name to come from the
  composer, and the package name would be typed in every file. Not taken; noted because the law does the same work
  either way.
