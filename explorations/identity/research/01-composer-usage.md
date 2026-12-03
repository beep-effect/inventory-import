---
type: Research
title: "How the identity composer is used today"
description: "A measured census of every place this repository roots, derives and calls an @beep/identity composer, which members and modules have callers, how names repeat at each call site, and what that means for the redesign."
from: explorations/identity
---

# How the identity composer is used today

Lane 01 of the identity exploration. Every number below was counted on branch `identity/exploration` at `5cb68a62`
over the `.ts` and `.tsx` files under `src/` and `test/` of `packages/*` and `apps/*` (2,323 files), leaving out
`node_modules`, `dist`, `.claude/worktrees`, `.scratch`, `*.d.ts` and the identity package itself
(`packages/foundation/modeling/identity`).

## How the counts were made

- **Member census (typed).** A throwaway ts-morph script (ts-morph 28 from the root `node_modules`, not committed)
  loaded all 2,323 files into one project (`module: NodeNext`, `strict`, `exactOptionalPropertyTypes`, types resolved
  through the workspace links) and recorded every property access `x.m` whose receiver's type is
  `IdentityComposer` (alias name, or a type with `annote`, `compose`, `create` and `identifier`), every tagged
  template whose tag has that type, and every direct call of such a value. It found 2,080 sites. For each it walked
  up to the call that receives the result (`arg2 of S.TaggedError()`, `arg0 of <schema>.pipe`, ...).
- **Cross-check (regex).** `rg -o '\$[A-Za-z0-9]*\.(annoteSchema|create|compose|make|...)\b'` over the same files.
  Every regex hit missing from the typed census was a comment, a string in a code generator, or the second line of a
  multi-line chain the typed census records at its first line. The typed numbers are the ones used.
- **Shapes and ceremony (syntactic).** A second ts-morph pass with no type checker read every
  `const v = $X.create("seg")`, every class whose `extends` is `S.Class`, `S.TaggedError`, `Context.Service`,
  `Context.Reference` or `HttpApiMiddleware.Service`, and every composer annotation call with its extras object.
- **Identifiers.** Each `src/internal/identity.ts` was imported with `bun` and its `identifier`, `slug` and `iri`
  printed; the same was done for one review composer to show what each member returns.
- **Imports.** `rg -n '^import .* from "@beep/identity[^"]*"'` over the same files, grouped by module and package.

"Vendored" in the tables follows the lane's rule: a package whose `package.json` name starts with `@beep/`. That rule
is wider than the repository's own words. `docs/architecture.md:403-405` and
`docs/upstream-internals-of-the-vendored-packages.md:4` name only four packages as copied from beep-effect:
`@beep/identity`, `@beep/schema`, `@beep/utils` and `@beep/types`. The other `@beep/*` packages (`csv`, `xlsx`,
`vocabulary`, `observability`, `browser`, `d1`, `better-auth`, `openrouter`, `infra`, `repo-cli`) are this
repository's own and carry the `@beep/` scope because `create-package` gives it to the drivers, foundation and
tooling families. Where the difference matters, the text says "truly vendored" for `@beep/schema` and `@beep/utils`
(the only two of the four that call a composer).

## 1. Where composers are rooted

Eighteen packages have a `src/internal/identity.ts`. Each exports one composer, rooted in one of two ways. The
identifier column is what `bun` printed for `.identifier`.

| File (export line) | Composer | Identifier | npm name |
| --- | --- | --- | --- |
| `packages/access/contract/src/internal/identity.ts:11` | `$AccessContractId` | `@beep/inventory/access/contract` | `@inventory/access-contract` |
| `packages/access/domain/src/internal/identity.ts:10` | `$AccessDomainId` | `@beep/inventory/access/domain` | `@inventory/access-domain` |
| `packages/access/host/src/internal/identity.ts:10` | `$AccessHostId` | `@beep/inventory/access/host` | `@inventory/access-host` |
| `packages/access/web/src/internal/identity.ts:10` | `$AccessWebId` | `@beep/inventory/access/web` | `@inventory/access-web` |
| `packages/usage/contract/src/internal/identity.ts:11` | `$UsageContractId` | `@beep/inventory/usage/contract` | `@inventory/usage-contract` |
| `packages/foundation/ui-system/form/src/internal/identity.ts:11` | `$FormId` | `@beep/inventory/form` | `@inventory/form` |
| `packages/kernel/src/internal/identity.ts:12` | `$KernelId` | `@beep/inventory/kernel` | `@inventory/kernel` |
| `packages/ontology/src/internal/identity.ts:11` | `$OntologyId` | `@beep/inventory/ontology` | `@inventory/ontology` |
| `packages/review/src/internal/identity.ts:11` | `$ReviewId` | `@beep/inventory/review` | `@inventory/review` |
| `packages/drivers/better-auth/src/internal/identity.ts:11` | `$BetterAuthId` | `@beep/better-auth` | `@beep/better-auth` |
| `packages/drivers/d1/src/internal/identity.ts:11` | `$D1Id` | `@beep/d1` | `@beep/d1` |
| `packages/drivers/openrouter/src/internal/identity.ts:11` | `$OpenrouterId` | `@beep/openrouter` | `@beep/openrouter` |
| `packages/foundation/browser/browser/src/internal/identity.ts:11` | `$BrowserId` | `@beep/browser` | `@beep/browser` |
| `packages/foundation/modeling/csv/src/internal/identity.ts:12` | `$CsvId` | `@beep/csv` | `@beep/csv` |
| `packages/foundation/modeling/vocabulary/src/internal/identity.ts:12` | `$VocabularyId` | `@beep/vocabulary` | `@beep/vocabulary` |
| `packages/foundation/modeling/xlsx/src/internal/identity.ts:12` | `$XlsxId` | `@beep/xlsx` | `@beep/xlsx` |
| `packages/foundation/primitive/observability/src/internal/identity.ts:11` | `$ObservabilityId` | `@beep/observability` | `@beep/observability` |
| `packages/infra/src/internal/identity.ts:10` | `$InfraId` | `@beep/infra` | `@beep/infra` |

The two flavours, verbatim:

```ts
// 9 packages: every @inventory/* package that has an identity.ts
import * as Id from "@beep/identity/Id"
export const $AccessWebId = Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("web").$WebId

// 9 packages: every @beep/*-named package of this repository that has an identity.ts
import { $I } from "@beep/identity/packages"
export const $CsvId = $I.compose("csv").$CsvId
```

What results:

- **The `Id.make("inventory")` flavour never yields the npm name.** All nine produce `@beep/inventory/<path>`, while
  the package is `@inventory/<name>`. `make` adds the `@beep/` scope to a bare base (its own doc example at
  `Id.ts:2057-2063`). The path also splits on the context folder (`access/web`) where the npm name joins with a hyphen
  (`access-web`).
- **The `$I` flavour yields the npm name** (`@beep/csv` for `@beep/csv`) because the package happens to be in the
  `@beep` scope. It also binds an authority, so `.iri` is `https://beep-effect.com/ns/csv`; the inventory flavour's
  `.iri` is `undefined`. No caller reads `.iri` (section 3).
- **Each hop names its segment twice.** A context package writes `compose("access").$AccessId.compose("web").$WebId`:
  the segment, then the same segment again as a PascalCase accessor. The accessor is the only way to get the
  composer back from `compose`, which returns a record keyed by that accessor (`Id.ts:1255-1257`). `compose("openrouter")` answers
  `$OpenrouterId`, not the module's own spelling `OpenRouter`.
- **`create-package` writes these lines.** `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts:383-389`
  chooses the flavour by family: `context` and `ui-system` get `Id.make("inventory")...`, `drivers`, `foundation` and
  `tooling` get `$I.compose(...)`. `kernel`, `ontology` and `review` use the inventory flavour without being one of
  those families.
- **The type-level PascalCase leaks into package naming.** `PackageName`
  (`packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts:81-89`) limits a name to four
  hyphen-joined words "which `@beep/identity` spells for up to four".

Other roots, outside any `identity.ts`:

| Package | Root | Sites |
| --- | --- | --- |
| `@beep/repo-cli` (no identity.ts) | `import { $RepoCliId } from "@beep/identity/packages"` in each file | 159 import statements, 163 `create` calls |
| `@beep/utils` (truly vendored) | `$UtilsId` from `@beep/identity/packages` and `$RepoUtilsId` from `@beep/identity` | 5 and 2 files |
| `@beep/schema` (truly vendored) | `export const $SchemaId = $BeepId.create("schema")` with `$BeepId` from `@beep/identity/Root` | `packages/foundation/modeling/schema/src/internal/SchemaId.ts:49` |

`@beep/utils` uses two composers in one package: `Random.ts:15` and `HostProcess.ts:22` yield
`@beep/repo-utils/...`, the other five files `@beep/utils/...`. `packages.ts` exports 224 composers
(`rg -c '^export const' packages/foundation/modeling/identity/src/packages.ts`); consumers import five of them
(`$I`, `$RepoCliId`, `$UtilsId`, `$SchemaId` in a doc comment only, `$CiopsId` in a test string only).

Packages with no `identity.ts` (17): `@inventory/app` (`apps/inventory`), `@inventory/model-app` (`apps/model`),
`@inventory/catalog-contract`, `@inventory/catalog-domain`, `@inventory/catalog-host`, `@inventory/catalog-web`,
`@inventory/client`, `@inventory/ui`, `@inventory/usage-domain`, `@inventory/patches` (no `src/`),
`@beep/repo-cli`, and the vendored `@beep/identity`, `@beep/schema`, `@beep/types`, `@beep/utils`,
`@beep/unsafe-assert`, `@beep/test-throw`. Counted with a loop over every `package.json` under `packages/` and
`apps/` testing for `src/internal/identity.ts`. None of the nine `@inventory/*` packages without one has a single
composer call: the catalog context, the client, the UI kit, usage-domain and both apps annotate by hand
(section 5).

## 2. How a module derives its local composer

There are 420 `create` calls. 406 have one shape, a module-level constant:

```ts
const $I = $KernelId.create("AccessError")          // packages/kernel/src/AccessError.errors.ts:19
```

405 of the 406 name the constant `$I`; the one exception is `$SchemaId` in `SchemaId.ts:49`. The other 14 are inline
chains with no constant, all in `@inventory/review`, `@inventory/access-*` and `@beep/repo-cli`:

```ts
$ReviewId.create("ReviewQueue").annoteSchema("Place", { description: "The current decision and visible row limit" })
// packages/review/src/Queue/values/Place.value.ts:20
```

The segment passed to `create` follows no single rule. Each segment was compared with its file's name, split as
`<Module>.<kind>.ts` (`AccessError.errors.ts` has module `AccessError`, kind `errors`):

| Segment is | Sites | `@beep/*` | Example |
| --- | --- | --- | --- |
| the module name, kind suffix dropped | 71 | 30 | `packages/ontology/src/Write.rules.ts:35` `"Write"` |
| the file name, kind suffix kept | 12 | 11 | `packages/access/domain/src/Access.memory.ts:26` `"Access.memory"` |
| the file name (the file has no kind) | 11 | 10 | `packages/infra/src/internal/Secret.ts:12` `"Secret"` |
| the module name in other case | 5 | 0 | `packages/ontology/test/support/ask.ts:43` `"Ask"` |
| the module name plus `Test` | 12 | 4 | `packages/ontology/test/Reason.test.ts:98` `"ReasonTest"` |
| the path from `src/` or the package root, suffix kept | 103 | 100 | `packages/access/domain/test/Rules.test.ts:26` `"test/Rules.test"` |
| that path with the suffix dropped | 14 | 3 | `packages/usage/contract/src/Allowance/ModelAllowance.port.ts:29` `"Allowance/ModelAllowance"` |
| a path naming another file | 77 | 54 | `packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts:60` `"commands/Deps/Deps.rules"` |
| a name unrelated to the file | 108 | 16 | `packages/review/src/Region/values/Fact.value.ts:12` `"ReviewRegion"` |
| inline chain, segment on a later line (not classified) | 7 | 5 | `packages/review/src/Grid/ReviewGrid.runtime.ts:77` |

So 185 of 420 segments (44%) name something other than the file they sit in. Most of those are deliberate:

- **A split keeps its old identity.** 79 of the 108 unrelated names are files under a `values/` folder that keep the
  segment of the module they were cut from. 69 are in `@inventory/review`. `packages/review/src/Draft/values/Act.value.ts:1-3`
  says why: "its identity is the one it had there (`$ReviewId.create("ReviewRegion")`)". The identifier is treated as
  a stable public name that must not change when a file moves.
- **A task file borrows its rules file's identity.** 54 of the 77 "another file" paths are `@beep/repo-cli`
  `.task.ts` and `.check.ts` files whose segment is the sibling `.rules` path.
- **The convention differs by package.** `@inventory/kernel` uses the module name in all 13 files; `@beep/repo-cli`
  uses the path from `src/` with the suffix (93 of 163); `@inventory/access-domain` and `@inventory/access-contract`
  use `<Folder>/<Module>` (`"Session/SessionState"`, `"People/PeopleStore"`); tests use `"<Module>Test"`,
  `"test/<file>"` or a fixture name (`"D1TestFixtures"`, `"jobsFixture"`).

Nothing derives the segment; every one of the 420 is typed by hand.

## 3. Member census

Typed census of every `IdentityComposer` member called on a composer outside the identity package. "Inv" is the
`@inventory/*` packages, "@beep" the `@beep/*`-named ones (of which the truly vendored `@beep/schema` and
`@beep/utils` hold 19 and 22 sites in all).

| Member | Sites | Inv sites / pkgs | @beep sites / pkgs | What receives the result |
| --- | --- | --- | --- | --- |
| `annoteSchema` | 1,284 | 354 / 9 | 930 / 11 | an argument of `<schema>.pipe(...)`: 1,091 first, 176 second, 15 third, 2 fourth |
| `create` | 420 | 187 / 9 | 233 / 11 | `const $I = ...` (406), or chained into `.annoteSchema` (14) |
| template tag `` $I`X` `` | 171 | 42 / 7 | 129 / 10 | first argument of `S.TaggedError<..>(id)` 66, `S.Class<..>(id)` 60, `Context.Service<..>()(id)` 39, `Context.Reference` 3, `HttpApiMiddleware.Service` 2, `expect` 1 |
| `annote` | 92 | 17 / 2 | 75 / 4 | second argument of `S.Class(..)(fields, annot)` 59, third of `S.TaggedError(..)(tag, fields, annot)` 25, `S.makeFilter` 6, `S.refine` 2 |
| `annoteError` | 65 | 25 / 5 | 40 / 9 | third argument of `S.TaggedError(..)(tag, fields, annot)` 65 |
| `compose` | 23 | 14 / 9 | 9 / 9 | the PascalCase accessor, only in the 18 `identity.ts` files |
| `annoteKey` (string overload) | 17 | 17 / 2 | 0 | an argument of a field's `.pipe(...)`; only `@inventory/form` and `@inventory/access-web` |
| `make` | 8 | 2 / 1 | 6 / 3 | `identifier:` of a check's annotations (2, kernel), `S.TaggedError` id (4, `@beep/schema`), `expect` (2) |

Representative sites, verbatim:

```ts
// annoteSchema
export const Role = LiteralKit(["viewer", "editor", "admin"]).pipe(
  $I.annoteSchema("Role", {                                  // packages/kernel/src/Role.schema.ts:25
$I.annoteSchema("EnvAssignment", { description: "An env-file line's name and value" })   // packages/infra/src/OpReferences.rules.ts:32
$I.annoteSchema("ActType", { description: "Whether a press is handed on as one row's decision or as a group's" })
                                                             // packages/review/src/Draft/values/Act.value.ts:29

// template tag
export class AccessClient extends Context.Service<AccessClient, AccessClientShape>()($I`AccessClient`) {}
                                                             // packages/access/web/src/Access.runtime.ts:37
export class ModelUnavailable extends S.TaggedError<...>($I`ModelUnavailable`)(   // packages/drivers/openrouter/src/OpenRouter.errors.ts:22
export class Drift extends S.Class<Drift, { readonly brand: unique symbol }>($I`Drift`)(   // packages/tooling/tool/cli/src/Sync.schema.ts:96

// annote
$I.annote("Drift", { description: "A place whose text differs from its source, and the text that repairs it" })
                                                             // packages/tooling/tool/cli/src/Sync.schema.ts:113
$I.annote("NameTaken", { description: "The supplier name was already in use" })  // packages/foundation/ui-system/form/test/Form.test.ts:50
const xmlSafe = S.makeFilter(isXmlSafe, $I.annote("XmlSafe", {   // packages/foundation/modeling/xlsx/src/XlsxCell.schema.ts:85-87

// annoteError
$I.annoteError<NotSignedIn>("NotSignedIn", {                 // packages/kernel/src/AccessError.errors.ts:66
$I.annoteError<LiftRefused>("LiftRefused", { description: "A record whose marks the lift cannot follow." })
                                                             // packages/ontology/src/Lift.rules.ts:62
$I.annoteError<StageNotDeployed>("StageNotDeployed", {       // packages/infra/src/InfraStage.service.ts:35

// annoteKey
$I.annoteKey("SignInForm.email", { description: "The email, as typed" })   // packages/access/web/src/SignIn/SignIn.form.ts:114
$I.annoteKey("Problems.form", { description: "What is wrong that no one box holds" })
                                                             // packages/foundation/ui-system/form/src/values/Problems.value.ts:21

// make
identifier: $I.make("InstantYear"),                          // packages/kernel/src/Text.schema.ts:90
>($I.make("LiteralKitTaggedUnionLiteralError"))(             // packages/foundation/modeling/schema/src/LiteralKit/LiteralKit.errors.ts:38
expect($BrowserId.make("Smoke"))                             // packages/foundation/browser/browser/test/Identity.test.ts:14
```

What the used members return, printed with `bun` for `$ReviewId.create("ReviewRegion")`:

```text
template      @beep/inventory/review/ReviewRegion/ActType
annote        {"description":"d","identifier":"@beep/inventory/review/ReviewRegion/ActType","title":"ActType"}
annoteSchema  same record, applied to the schema
annoteError   {"description":"d","identifier":"@beep/inventory/review/ReviewRegion/Oops","title":"Oops"}
annoteKey     {"description":"d","identifier":"@beep/inventory/review/ReviewRegion/Row.name","title":"Row.name"}
```

Every used member produces one of two things: the identifier string, or `{ identifier, title, description, ...extras }`
where `title` is the last segment typed by the caller. `annoteKey` puts the dotted key text (`Row.name`) in `title`.

**Members with zero call sites outside the identity package:** `annoteClass`, `annoteHttp`, the generic
`annoteKey<Parent>()` overload, `class`, `key` (both overloads), `rebase`, `string()`, `symbol()`, the getters
`identifier`, `value`, `iri`, `curie`, `slug` and `vocabRegistry`, and calling a composer as a plain function. Of
the interface's 22 members (counting the template call and both `annoteKey` overloads), 8 have callers. The unused
ones carry most of the type machinery: `class`, `key`, `curie`, `iri` and `vocabRegistry` exist for the ontology
binding (`class` at `Id.ts:1221`, `curie` at 1301, `iri` at 1333, `key` at 1368-1369, `vocabRegistry` at 1473), which is also why `Id.ts:51` imports the 966-line generated
`Registry.data.ts` as the default vocabulary type.

## 4. Which modules of @beep/identity are imported

Real `import` statements (comments and code-generator strings left out):

| Module | Import sites | Packages (sites) | Kind |
| --- | --- | --- | --- |
| `@beep/identity/packages` | 173 | `@beep/repo-cli` (159), `@beep/utils` (5), the nine `$I`-flavour `identity.ts` (1 each) | all `@beep/*` |
| `@beep/identity/Id` | 9 | the nine `@inventory/*` `identity.ts` files (1 each) | all `@inventory/*` |
| `@beep/identity/Defect` | 7 | `@beep/schema` (3), `@beep/utils` (4) | truly vendored only |
| `@beep/identity/Vocab` | 6 | `@beep/vocabulary` (4: `Pointer.ts:27`, `Rdf.vocab.ts:11`, two tests), `@inventory/kernel` (1: `Terms.rules.ts:11`), `@inventory/ontology` (1: `test/Pointers.test.ts:40`) | `import type` only |
| `@beep/identity` (index) | 2 | `@beep/utils` (`Random.ts:9`, `HostProcess.ts:17`, both for `$RepoUtilsId`) | truly vendored only |
| `@beep/identity/Root` | 1 | `@beep/schema` (`internal/SchemaId.ts:26`, for `$BeepId`) | truly vendored only |
| `Term`, `Iri`, `PnLocal`, `IdentityRegistry`, `Fibered`, `Authority` | 0 | none | |

- `Vocab` is used only for two types, `Curie<V>` and `VocabShape`, by `@beep/vocabulary`'s pointer makers. The
  kernel's `aboutClass`, `aboutProperty`, `aboutScheme` and `aboutPath` (`packages/kernel/src/Terms.rules.ts:21-48`)
  are built from them, and they are how a schema is tied to an ontology term today (section 6), not through the
  composer.
- `Defect` exports one function, `defect` (`Defect.ts:42`), which `@beep/schema` and `@beep/utils` call. It has
  nothing to do with identity.
- `Term` (1,933 lines), `Iri` (954), `PnLocal` (453), `IdentityRegistry` (374) and `Fibered` (220), 3,934 lines in
  all, have no importer outside the package, and inside it only `index.ts`, each other and the package's tests import
  them; `Id.ts` imports none of them (`rg -l 'from "[^"]*[/.]Term(\.ts)?"'` and the same for each). Together with
  `packages.ts` (4,272 lines, 5 of 224 exports used) and `Registry.data.ts` (966 lines), about 9,170 of the 11,942
  source lines serve no caller in this repository.

## 5. The repeated ceremony

Each declaration writes its name by hand at every place the composer needs it.

| Shape | Sites (inv) | Times the name is written |
| --- | --- | --- |
| ``class X extends S.TaggedError<X, ..>($I`X`)("X", {..}, $I.annoteError<X>("X", {..}))`` | 56 (21) | 6: class, type argument, template, tag, `annoteError` type argument, `annoteError` string |
| ``class X extends S.TaggedError<X, ..>($I`X`)("X", {..}, $I.annote("X", {..}))`` | 9 (0) | 5 |
| ``class X extends S.Class<X, ..>($I`X`)(fields, $I.annote("X", {..}))`` | 59 (0) | 4 |
| ``class X extends Context.Service<X, Shape>()($I`X`)`` | 39 (17) | 3 (also `HttpApiMiddleware.Service`, 2) |
| `export const X = ...pipe($I.annoteSchema("X", {..}))` | 695 | 2 |
| `class X extends <schema>.pipe($I.annoteSchema("X", {..}))` | 569 | 2 plus the type argument where there is one |

Verbatim, the six-times case:

```ts
export class NotSignedIn extends S.TaggedError<NotSignedIn, { readonly brand: unique symbol }>($I`NotSignedIn`)(
  "NotSignedIn",
  { ... },
  $I.annoteError<NotSignedIn>("NotSignedIn", {
                                                             // packages/kernel/src/AccessError.errors.ts:57-66
```

Agreement:

- **Classes.** 192 class declarations use the composer for their id or their annotation (60 in `@inventory/*`). In
  every one the names agree: all 65 tagged errors with a template id have class, id, tag and annotation identical;
  all 59 `S.Class` with template and `annote` likewise. The script flagged two candidates and neither is a bug:
  `packages/access/web/src/Access/AccessForms.runtime.ts:67` passes a `const formPressFailedTag = "FormPressFailed"`
  to both places, and `packages/client/test/SayError.test.ts:263` uses no composer.
- **`annoteSchema`.** 1,264 of 1,284 calls repeat the name of the constant or class they annotate. 18 differ and 2
  sit in arrow functions with no name. The 18 are deliberate, a prefix or suffix that makes a local name unique in
  the package: `const Profile` annotated `"AssertionsProfile"`
  (`packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts:355`), `class EditTextShape` annotated
  `"EditText"` (`packages/review/src/Row/values/EditText.value.ts:50`), `const versionNumber` annotated
  `"VersionNumber"` (`packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts:164`).
- **Collisions.** The 1,477 distinct full identifiers (composer root, segment and name, resolved per file) contain
  no identifier declared in two files. Nothing checks this; it holds by care.

So the disagreement bug class has no live instance today. The cost is the typing, the noise in review, and that
every rename must touch two to six places with nothing to catch a miss.

**Description extras.** Every one of the 1,458 composer annotation calls (`annoteSchema`, `annote`, `annoteError`,
`annoteKey`) passes a literal object with a `description`; none is bare. Other keys: `examples` 11, `title` 10,
`httpApiStatus` 9, `expected` 6, `arbitraryConstraint` 1, and 11 spreads of the kernel's ontology pointers
(`...aboutClass("inv:Member")`, `packages/kernel/src/Member.schema.ts:147-150`).

Where the description goes missing is outside the composer (lane 02 counts these in full). In the same class
shapes: 48 `S.TaggedError` with neither id nor annotation (40 in `@inventory/*`), 23 with a bare `{ description }`
object (all `@inventory/*`), 15 with no id but a composer `annote`, and 60 `Context.Service` keyed by a string
literal (55 in `@inventory/*`: 21 `catalog-domain`, 15 `client`, 12 `app`). Those hand-written keys use the npm
scope, `"@inventory/catalog-domain/..."`, while the composer's keys use `"@beep/inventory/..."`: the repository
runs two key namespaces for the same kind of thing. The 248 `@alchemy.run/domain` block classes
(`rg -o 'extends Domain\.\w+'`, 52 `Rejection`, 41 `Event`, 40 `Command`, 22 `Model`, ...) use the composer
nowhere.

## 6. What callers do by hand around the composer

Searched with `rg` for `${$X...}` interpolation, `$XId +` concatenation, `Symbol.for(` and reads of the getters.

- **No string surgery on identifiers.** There is no `${$I.identifier}/x`, no concatenation onto a composer, and the
  one `Symbol.for(` (`packages/foundation/modeling/schema/test/collectAnnotationsAt.test.ts:131`) is unrelated. No
  caller reads `identifier`, `value`, `slug`, `iri` or `curie`. Callers use the composer only through `create`, the
  template and the four `annote*` methods.
- **An identifier for a check.** `packages/kernel/src/Text.schema.ts:90` writes `identifier: $I.make("InstantYear")`
  inside a check's annotation record by hand, because no member annotates a check other than through `annote`
  (which `S.makeFilter` takes at 6 sites).
- **Span names are typed separately.** 1,090 `Effect.fn("...")` and `Effect.fnUntraced("...")` names are string literals on the same line: 940
  dotted `"Service.method"` (`"GitHub.create"`, `"BetterAuth.session"`), 150 bare. 39 `withSpan("...")` calls
  likewise. None is derived from a composer, so the span `GitHub.create` and the service key
  `@beep/repo-cli/.../GitHub` are two names for one thing.
- **The app undoes the long identifier.** `apps/inventory/src/api/v1/Document.rules.ts:119-126` renames OpenAPI
  components because Effect "names a schema with an identity identifier by its whole path
  (`_beep_inventory_kernel_AccessError_Forbidden`, from `@inventory/kernel`)"; the rule gives each component "its own
  name (the last part of the path)". That is the `title` the composer already writes, recovered by hand downstream.
- **Ontology links go around the composer.** 46 spreads of `aboutClass` (21), `aboutProperty` (15), `aboutPath` (6)
  and `aboutScheme` (4) attach ontology terms to annotations; the composer's own `class`, `key` and `vocabRegistry`
  have no caller.
- **Laws read the method names.** `packages/tooling/tool/cli/src/commands/Laws/internal/shapesCode.ts:633,637`
  (`name === "annoteSchema"`), `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIdiomHints.rules.ts:97`
  (`HashSet.make("annoteSchema", "annote")`), the advice text in
  `packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts:301`, and the composer lines generated by
  `CreatePackage.data.ts:383-389` all hard-code today's API. A rename has to move them too.

## What this means for the redesign

The evidence narrows the job. Of the composer's surface, eight members carry all 2,080 call sites, and they reduce to
two outputs: an identifier string and `{ identifier, title, description }`. The rest of the package (ontology terms,
IRIs, the 224-entry registry, the vocabulary-typed `key` and `class`) has no caller here.

1. **Root a package in one call from its npm name.** Replace both flavours with one constructor whose argument is the
   package's own name, e.g. `export const $I = Identity.package("@inventory/access-web")`, and make the result the
   identifier verbatim. This removes the `compose(...).$XId` record hop, the four-word PascalCase limit on package
   names, the `@beep/inventory/...` versus `@inventory/...` split, and the second namespace the hand-written
   `Context.Service` keys use. Choices: keep the literal-typed identifier (`IdentityComposer<"@inventory/access-web">`)
   or type it as a branded string only; derive the name from `package.json` at check time (a law comparing the
   argument with the manifest) rather than at run time.
2. **Make the identifier change only when someone means it to.** 185 segments already disagree with their file
   because identities were kept across moves. Options: (a) keep a hand-typed module segment and add a law that each
   full identifier is unique and is listed in a ledger, so a change is visible in review; (b) derive the segment from
   the file path and accept that a move renames; (c) drop the module segment and make identifiers
   `<package>/<Name>`, unique per package, which the 1,477 identifiers already satisfy with no collision across files
   (not verified for collisions of bare names within a package).
3. **Say the name once.** The six-times tagged error and the four-times class are the ergonomic cost Benjamin sees.
   Options: class-maker helpers on the composer that take the name once and return the Effect base class
   (`$I.TaggedError<NotSignedIn>()("NotSignedIn", fields, { description })`,
   `$I.Service<AccessClient, Shape>()("AccessClient")`, `$I.Class<Drift>()("Drift", fields, { description })`),
   so the tag, id and title come from one argument; or keep thin annotations and add a law that the class name, tag,
   id and annotation name agree (today true at all 192 sites, so the law would start green). The 1,264 `annoteSchema`
   calls that repeat their constant's name could stay as they are; TypeScript cannot see the binding name.
4. **Cut the surface to what is called.** Keep `create` (or its replacement), the template or a `key` form for service
   keys, one annotation maker that also covers filters and keys, and the error annotation. Drop `annoteClass`,
   `annoteHttp`, the generic `annoteKey<Parent>()`, `class`, `key`, `rebase`, `string`, `symbol`, and the
   `iri`/`curie`/`slug`/`vocabRegistry` getters, with `Term`, `Iri`, `PnLocal`, `IdentityRegistry`, `Fibered`,
   `Authority`, `Registry.data.ts` and most of `packages.ts`. Move `defect` to where its two callers live or to
   `@beep/utils`. If ontology binding should go through identity, that is a new design around the kernel's
   `about*` pointers, not a reason to keep the unused members.
5. **Let the composer own the names others derive.** A span name (`$I.span("create")` or the service's `.key`
   reused by `Effect.fn`), and the short component name the OpenAPI rule recovers, are both derivable from the
   identifier and `title`; today they are typed or reconstructed by hand.
6. **Plan the migration surface.** 1,458 annotation calls, 420 `create` calls, 171 template ids, 23 `compose` calls
   in 18 `identity.ts` files, the `create-package` generator and three law modules that match method names. The
   truly vendored `@beep/schema` and `@beep/utils` hold 41 call sites; with no upstream they can move with the rest.
7. **Enforcement has a clear starting set.** The nine `@inventory/*` packages with no `identity.ts` (catalog four,
   client, ui, usage-domain, both apps) hold every string-keyed service and every bare tagged error counted in
   section 5. Lane 02 has the full count.

## Not checked

- Files other than `.ts`/`.tsx` under `src/` and `test/` (configuration files, `.mts`, Markdown code blocks), and
  beep-effect's own use of the composer.
- The typed census used one project with uniform compiler options, not each package's `tsconfig`. Its results match
  the regex cross-check member by member, apart from comments and multi-line chains, but a value of composer type
  bound to a name without `$` and called through a path the regex cannot see would only be found by the typed pass.
- Whether any identifier string is read at run time beyond the OpenAPI component names (logs, traces, stored
  records, JSON Schema `$id`).
- Collisions of bare names within one package, which matter for option 2(c).
- The seven inline `create` chains whose segment sits on a later line were counted but not classified in section 2.
- Which packages beep-effect itself treats as vendored beyond the four named in `docs/architecture.md`.
