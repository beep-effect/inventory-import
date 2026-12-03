---
type: Research
title: "Where a name is written by hand instead of through the composer"
description: "A census of every site in the repository's own source that names a schema, error, service, span, endpoint or key, classified as minted by an identity composer, a hand-written literal, or absent."
from: explorations/identity
---

# Where a name is written by hand instead of through the composer

Lane 02 of the identity exploration. The question: across the repository's own packages, where does a declaration that
takes a string key, identifier or name get it from an identity composer, where is it typed by hand, and where is it
missing? The numbers below are what the redesign has to absorb, and they decide which hand-written format, if any, the
new composer should adopt.

## Method

**Scope.** "Own source" is every `src/` folder of a package whose `package.json` name starts with `@inventory/`:
the four access packages, the four catalog packages, `usage/contract`, `usage/domain`, `client`, `kernel`, `ontology`,
`review`, `foundation/ui-system/form`, `foundation/ui-system/ui`, plus `apps/inventory/src`, `apps/inventory/cli/src`
(part of `@inventory/app`, reported as its own row) and `apps/model/src`. That is 1,119 `.ts`/`.tsx` files.
Tests (`test/` of the same packages) are reported separately. Vendored packages (name starts with `@beep/`) are
reported briefly at the end. `packages/patches` has no `src/`. `node_modules`, `dist`, `.d.ts`, `.claude/worktrees`,
`.scratch` and `scratchpad/` are excluded.

**Tool.** A one-off script on `oxc-parser` 0.161.0 (the parser the repository's laws use), run from the session
scratchpad and not committed. It parses every file and walks the AST. Rules:

- A name argument is **composer** when its expression is rooted in an identifier starting with `$` (`$I`,
  `$AccessWebId`, ...): a call (`$I.annote(...)`, `$I.make(...)`), a tagged template (`` $I`Sessions` ``) or a member.
  It is **literal** when it is a string literal or a template literal. It is **indirect** when it is another
  expression (a variable). It is **absent** when the slot is empty or the annotation record has no `identifier`.
- **Schema classes**: `class X extends S.Opaque<X>()(expr)`, `S.Class<X>(id)(fields, ann)`, `Model.Class`. For
  `S.Opaque` the identity is read from the annotations on the outer chain of `expr` (`.annotate({...})`,
  `.pipe(S.annotate(...))`, `.pipe($I.annoteSchema(...))`).
- **Non-class schemas**: top-level `const` whose initializer is rooted at `S.<Uppercase>`, `S.suspend`/`S.declare`/
  `S.brand`/..., `LiteralKit(...)`, or carries a schema `annotate`/`pipe` step. Exported ones are "schema-export",
  the rest "schema-local". Nested schemas inside expressions are not counted as declarations.
- **Struct fields**: each property of an `S.Struct`/`S.TaggedStruct` object, of `S.Class` fields and of
  `S.TaggedError` fields. **composer** = `$I.annoteKey(...)` on its chain; **hand record** = `S.annotateKey({...})`
  or `.annotateKey({...})`; **absent** = neither. `S.tag(...)` fields are counted apart.
- **Errors**: `class X extends S.TaggedError<X>(id?)(tag, fields, ann?)`; the identity is the annotation record.
- **Services**: `Context.Service<...>()(key)`, `Context.Reference(key)`, `RpcMiddleware.Service`,
  `HttpApiMiddleware.Service`.
- **Spans and functions**: `Effect.fn(arg0)`, `Effect.fnUntraced`, `Effect.withSpan`, `Effect.annotateLogs`/
  `annotateSpans` keys, `Metric.counter|gauge|histogram|...` names.
- **HTTP**: `HttpApi.make`, `HttpApiGroup.make`, `HttpApiEndpoint.get|post|...`; `Rpc.make`/`RpcGroup.make` (zero).
- **Other keys**: `Cloudflare.Workflow`/`Cloudflare.Worker` names, `Cloudflare.Workflows.task` step names,
  `Atom.kvs` keys, `Atom.searchParam`, `localStorage.*Item`, `Config.*("NAME")`.
- **Domain blocks**: every call whose callee is `Domain.<Uppercase>`; counted only (lane 03 censuses them).

**Cross-checks with rg** (same scope, `P` = the fifteen `src` globs above):

```sh
P="packages/access/*/src packages/catalog/*/src packages/usage/*/src packages/client/src packages/kernel/src \
packages/ontology/src packages/review/src packages/foundation/ui-system/*/src apps/inventory/src \
apps/inventory/cli/src apps/model/src"
eval "rg -o -g '*.{ts,tsx}' 'extends S\.Opaque<' $P" | wc -l        # 614 (AST: 614)
eval "rg -o -g '*.{ts,tsx}' 'extends S\.TaggedError<' $P" | wc -l   # 75  (AST: 75)
eval "rg -o -g '*.{ts,tsx}' 'Context\.Service<' $P" | wc -l         # 40  (AST: 40)
eval "rg -o -g '*.{ts,tsx}' 'Context\.Reference<' $P" | wc -l       # 5   (AST: 5)
eval "rg -o -g '*.{ts,tsx}' '(Rpc|HttpApi)Middleware\.Service<' $P" | wc -l  # 4 (AST: 4)
eval "rg -o -g '*.{ts,tsx}' 'Effect\.fnUntraced\(' $P" | wc -l      # 173 (AST: 173)
eval "rg -o -g '*.{ts,tsx}' 'S\.brand\(\"' $P" | wc -l              # 17  (AST: 17)
eval "rg -o -g '*.{ts,tsx}' 'identifier: \"' $P" | wc -l           # 386 (AST counts 356 at declarations; the rest
                                                                   # are nested schemas)
```

## The headline

Of 1,137 nominal declarations (schema classes, exported schemas, error classes, service keys) in own source, **303
(27%) take their identity from a composer, 373 (33%) carry a hand-written literal and 461 (41%) carry none**. The split
is by package, not by file: nine packages have `src/internal/identity.ts` and are on the composer almost entirely; the
other ten have no composer module and use it nowhere. The four catalog packages alone hold 713 of the 1,137 sites and
none of the composer's 303.

The hand-written literals do not agree with the composer's output either. The composer mints
`@beep/inventory/access/web/Access.runtime/AccessClient` (checked by evaluating
`$AccessWebId.create("Access.runtime").make("AccessClient")`), while every hand-written service key reads
`@inventory/catalog-domain/Answer/Answerer.port/Answerer`: a different scope (`@beep` against `@inventory`) and a
different package segment (`access/web` against `catalog-domain`, the package's real name).

## Packages: fully, partly, not at all

Nominal sites only (schema classes, exported schemas, error classes, service keys), own `src/`. "Files" is the number
of files that mention a composer (`$...Id` or `const $I`) against the package's file count.

| Package | Has `internal/identity.ts` | Files on composer | Sites | Composer | Literal | Absent | Standing |
| --- | --- | --- | --- | --- | --- | --- | --- |
| packages/access/contract | yes | 14 / 15 | 22 | 22 | 0 | 0 | fully |
| packages/access/domain | yes | 16 / 25 | 26 | 26 | 0 | 0 | fully |
| packages/access/host | yes | 11 / 16 | 19 | 19 | 0 | 0 | fully |
| packages/usage/contract | yes | 4 / 5 | 9 | 9 | 0 | 0 | fully |
| packages/foundation/ui-system/form | yes | 7 / 13 | 7 | 7 | 0 | 0 | fully |
| packages/access/web | yes | 20 / 41 | 24 | 23 | 0 | 1 | partly |
| packages/kernel | yes | 14 / 17 | 31 | 30 | 1 | 0 | partly |
| packages/ontology | yes | 13 / 21 | 77 | 75 | 0 | 2 | partly |
| packages/review | yes | 78 / 149 | 99 | 92 | 0 | 7 | partly |
| packages/catalog/contract | no | 0 / 96 | 190 | 0 | 130 | 60 | not at all |
| packages/catalog/domain | no | 0 / 289 | 340 | 0 | 184 | 156 | not at all |
| packages/catalog/host | no | 0 / 36 | 76 | 0 | 4 | 72 | not at all |
| packages/catalog/web | no | 0 / 84 | 107 | 0 | 13 | 94 | not at all |
| packages/usage/domain | no | 0 / 14 | 8 | 0 | 2 | 6 | not at all |
| packages/client | no | 0 / 34 | 30 | 0 | 8 | 22 | not at all |
| packages/foundation/ui-system/ui | no | 0 / 160 | 21 | 0 | 10 | 11 | not at all |
| apps/inventory (src) | no | 0 / 51 | 27 | 0 | 12 | 15 | not at all |
| apps/inventory/cli | no | 0 / 35 | 13 | 0 | 2 | 11 | not at all |
| apps/model | no | 0 / 18 | 11 | 0 | 7 | 4 | not at all |

The exceptions in the "partly" packages, all of them:

- `packages/access/web/src/SignIn/SignIn.form.ts:217` `RefusedBox = S.Literals([...])`, no annotation.
- `packages/kernel/src/Activity.schema.ts:51` `class Activity extends Model.Class<Activity>("Activity")(`.
- `packages/ontology/src/internal/terms.ts:105` `Curie`, `packages/ontology/src/Pointers.rules.ts:378`
  `ConceptLocal`: exported, no annotation.
- `packages/review`: `Draft/values/Count.value.ts:11`, `Region/values/Cells.value.ts:13`,
  `Draft/values/HistoryStep.value.ts:10`, `Draft/values/ReviewHistory.value.ts:14` (no annotation) and three errors
  without an annotation record: `Region/HeldDownload.browser.ts:21`, `Region/PhoneDrawer.browser.ts:12`,
  `SavedProgress/SavedFile.browser.ts:27`.

`packages/kernel`, `ontology`, `review` and `form` build their composer with `Id.make("inventory").$InventoryId.compose(...)`
like the access packages; the vendored `@beep/*` packages import `$I` from `@beep/identity/packages`.

## Schema classes

618 classes: 614 `S.Opaque`, 3 `S.Class`, 1 `Model.Class`. Composer 139, literal 207, absent 272.

| Package | Total | Composer | Literal | Absent |
| --- | --- | --- | --- | --- |
| access/contract, access/domain, access/host, access/web | 45 | 45 | 0 | 0 |
| catalog/contract | 94 | 0 | 78 | 16 |
| catalog/domain | 198 | 0 | 109 | 89 |
| catalog/host | 64 | 0 | 1 | 63 |
| catalog/web | 73 | 0 | 9 | 64 |
| usage/contract | 3 | 3 | 0 | 0 |
| usage/domain | 4 | 0 | 0 | 4 |
| client | 19 | 0 | 2 | 17 |
| kernel | 6 | 5 | 1 | 0 |
| ontology | 39 | 39 | 0 | 0 |
| review | 45 | 43 | 0 | 2 |
| ui-system/form | 4 | 4 | 0 | 0 |
| ui-system/ui | 9 | 0 | 2 | 7 |
| apps/inventory | 13 | 0 | 4 | 9 |
| apps/model | 2 | 0 | 1 | 1 |

The annotation record: of the 272 without an identifier, 246 still carry a `description` and 26 carry nothing. Every
composer site carries a description. One site in own source writes a `title` by hand (a schema-local); the composer
derives `title` from the segment.

Literal form, `packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:26` (identifier differs from the
class name `Taken`):

```ts
class Taken extends S.Opaque<Taken, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("taken") }).annotate({ identifier: "CatalogAllowanceTaken", ...
```

Also `packages/catalog/domain/src/Answer/values/ModelQuestion.value.ts:15` and
`packages/catalog/contract/src/Assistant/values/CatalogColumn.value.ts:54`.

Absent form, `packages/catalog/host/src/internal/stockingColumns.ts:28`:

```ts
class StockingColumnValues extends S.Opaque<StockingColumnValues, { readonly brand: unique symbol }>()(
  S.Struct(stockingColumns).annotate({ description: "The ...
```

Also `packages/catalog/host/src/internal/auditLine.ts:21` and `packages/catalog/contract/src/Assistant/values/ViewChange.value.ts:21`.

## Non-class schemas

**Exported** (395): composer 118, literal 128, absent 149 (114 of the absent have a description, 35 nothing). Roots:
`LiteralKit` 143, another schema piped or annotated 94, `S.String` 54, `S.Union` 37, `S.TaggedUnion` 21, `S.Int` 12.

| Package | Total | Composer | Literal | Absent |
| --- | --- | --- | --- | --- |
| access (4 packages) | 28 | 27 | 0 | 1 |
| catalog/contract | 84 | 0 | 52 | 32 |
| catalog/domain | 120 | 0 | 54 | 66 |
| catalog/host | 11 | 0 | 3 | 8 |
| catalog/web | 28 | 0 | 3 | 25 |
| usage/contract | 3 | 3 | 0 | 0 |
| usage/domain | 3 | 0 | 1 | 2 |
| client | 7 | 0 | 6 | 1 |
| kernel | 14 | 14 | 0 | 0 |
| ontology | 26 | 24 | 0 | 2 |
| review | 51 | 49 | 0 | 2 |
| ui-system/form | 1 | 1 | 0 | 0 |
| ui-system/ui | 10 | 0 | 6 | 4 |
| apps/inventory | 3 | 0 | 1 | 2 |
| apps/inventory/cli | 2 | 0 | 0 | 2 |
| apps/model | 4 | 0 | 2 | 2 |

**Module-local** top-level schemas (277): composer 52, literal 19, absent 206 (145 with nothing at all).

Literal form, `packages/catalog/contract/src/Import/values/ChangeSource.value.ts:10`:

```ts
ChangeSource = LiteralKit(["rule", "model", "person"]).annotate({ identifier: "ChangeSource", description: ...
```

Also `packages/catalog/contract/src/Import/values/MatchHow.value.ts:10`,
`packages/foundation/ui-system/ui/src/values/Theme.value.ts:11`.

Absent form, `packages/catalog/web/src/internal/QueuedReviewAct.schema.ts:22`:

```ts
QueuedCommand = S.Union([ DecideRow.Command, UndoRowStep.Command, DecideGroup.Command, UndoGroup.Command ])
  .pipe(S.toTaggedUnion("_tag"))
```

Also `QueuedReviewAct.schema.ts:56` (`LiteralKit([...]).annotate({ description: ... })`) and
`apps/inventory/src/server/Models.service.ts:562` (`ConfirmRefusal = S.Union([...])`, module-local).

`S.declare` (12 top-level): literal 7, absent 4, composer 1, e.g.
`packages/catalog/contract/src/Item/values/UnitCost.value.ts:32` `S.declare(isCost, { identifier: "Cost", ...`.

**Brands.** All 17 `S.brand(...)` names are literals, including in composer packages, so a composer-annotated brand
writes its name twice: `packages/access/contract/src/values/AccountEmail.value.ts:19`
`S.brand("AccountEmail"), $I.annoteSchema("AccountEmail", {...})`. 15 of 17 brand names equal the constant's name.

**Duplicated literal identifiers.** Three bare identifiers are written at two declarations each: `RowOutcome`
(`packages/catalog/contract/src/Import/values/ReviewOutcome.value.ts:15`, `RowOutcome.value.ts:88`), `RowPart`
(`packages/catalog/contract/src/values/RowPosition.value.ts:18`, `packages/catalog/domain/src/Review/values/RowPart.value.ts:12`),
`SearchText` (`packages/foundation/ui-system/ui/src/values/SearchText.value.ts:15`, `TableSearch.runtime.ts:28`).
A bare name has no package or module segment to keep them apart.

## Struct field annotations

2,536 fields; 204 are `S.tag(...)` discriminators. Of the other 2,332: composer (`$I.annoteKey`) 16, hand record
(`S.annotateKey({...})` or `.annotateKey({...})`) 1,123, absent 1,193. All 16 composer sites are in
`packages/access/web` (8) and `packages/foundation/ui-system/form` (8); their segment is `"<Struct>.<field>"`
(`SignIn.form.ts:114` `$I.annoteKey("SignInForm.email", { description: "The email, as typed" })`).

| Package | Fields | Composer | Hand record | Absent |
| --- | --- | --- | --- | --- |
| catalog/domain | 729 | 0 | 329 | 400 |
| catalog/contract | 343 | 0 | 191 | 152 |
| catalog/host | 322 | 0 | 3 | 319 |
| catalog/web | 237 | 0 | 74 | 163 |
| review | 234 | 0 | 182 | 52 |
| ontology | 97 | 0 | 96 | 1 |
| ui-system/ui | 50 | 0 | 25 | 25 |
| access/web | 45 | 8 | 16 | 21 |
| apps/inventory | 44 | 0 | 37 | 7 |
| access/host | 40 | 0 | 40 | 0 |
| client | 35 | 0 | 24 | 11 |
| kernel | 34 | 0 | 30 | 4 |
| access/contract | 33 | 0 | 21 | 12 |
| apps/inventory/cli | 33 | 0 | 33 | 0 |
| access/domain | 29 | 0 | 6 | 23 |
| ui-system/form | 9 | 8 | 0 | 1 |
| usage/domain | 8 | 0 | 8 | 0 |
| apps/model | 6 | 0 | 4 | 2 |
| usage/contract | 4 | 0 | 4 | 0 |

The hand record is the standard's own example (`docs/standards/schema-first.md:25` allows `S.annotateKey` or
`$I.annoteKey`), so even the composer packages use `S.annotateKey` for 1,123 fields and `$I.annoteKey` for 16. Hand
records carry a description and no identifier in 1,113 of 1,123 cases. Absent fields are mostly a schema reference
(`packages/catalog/host/src/internal/changeInsert.ts:72` `change: Change`) or a transformation
(`packages/catalog/host/src/internal/draftJournal.ts:22` `payload: S.fromJsonString(DraftFact)`); catalog/host's row
structs (319 of 322 absent) are database rows.

## Error classes and their `_tag`

75 `S.TaggedError` classes (no `TaggedErrorClass` or `ErrorClass` in own source). Identity by annotation record:
composer 33 (24 `$I.annoteError`, 9 `$I.annote`), literal 2, absent 40 (19 with a description, 21 with no record).

| Package | Total | Composer | Literal | Absent |
| --- | --- | --- | --- | --- |
| access (3 packages) | 12 | 12 | 0 | 0 |
| catalog/contract | 12 | 0 | 0 | 12 |
| catalog/domain, host | 2 | 0 | 0 | 2 |
| catalog/web | 5 | 0 | 0 | 5 |
| usage/contract | 2 | 2 | 0 | 0 |
| client | 4 | 0 | 0 | 4 |
| kernel | 6 | 6 | 0 | 0 |
| ontology | 11 | 11 | 0 | 0 |
| review | 3 | 0 | 0 | 3 |
| ui-system/form | 2 | 2 | 0 | 0 |
| ui-system/ui | 2 | 0 | 2 | 0 |
| apps/inventory | 4 | 0 | 0 | 4 |
| apps/inventory/cli | 9 | 0 | 0 | 9 |
| apps/model | 1 | 0 | 0 | 1 |

`_tag` against name: in 74 of 75 the `_tag` literal equals the class name; the 75th passes a constant
(`packages/access/web/src/Access/AccessForms.runtime.ts:67`, `formPressFailedTag`). Where a composer annotates, the
segment equals the `_tag` in all 32 sites with a literal segment. So a composer error writes the same word up to three
times, and 21 of them four times, because 21 also pass the first-call identifier
(`packages/access/contract/src/People/People.rejection.ts:24`):

```ts
class PersonNotFound extends S.TaggedError<PersonNotFound, { readonly brand: unique symbol }>($I`PersonNotFound`)(
  "PersonNotFound", { reason }, $I.annoteError<PersonNotFound>("PersonNotFound", { ... })
```

The other 52 error classes pass no first-call identifier. Absent form, `packages/catalog/contract/src/Import/Import.rejection.ts:48`:

```ts
class ColumnNotFound extends S.TaggedError<ColumnNotFound, { readonly brand: unique symbol }>()(
  "ColumnNotFound", { reason: reasonForPerson }, { description: ...
```

Also `packages/catalog/contract/src/Answer/AiUnavailable.rejection.ts:34`, `packages/catalog/web/src/Upload.atoms.ts:80`
(`("ReadFailed", { message: S.String })`, no record). Literal form:
`packages/foundation/ui-system/ui/src/components/data-grid/data-grid-utils.ts:117` and
`packages/foundation/ui-system/ui/src/components/file-upload.tsx:259` (`identifier` written in the record).

## Context services and references

49 keys: 40 `Context.Service`, 5 `Context.Reference`, 2 `RpcMiddleware.Service`, 2 `HttpApiMiddleware.Service`.
Composer 13, literal 36, absent 0. Every composer key is a tagged template (`` Context.Service<...>()($I`Sessions`) ``,
`packages/access/host/src/SessionIdentity.adapter.ts:96`).

| Package | Total | Composer | Literal |
| --- | --- | --- | --- |
| access/domain | 4 | 4 | 0 |
| access/host | 1 | 1 | 0 |
| access/web | 1 | 1 | 0 |
| catalog/domain | 21 | 0 | 21 |
| catalog/web | 1 | 0 | 1 |
| usage/contract | 1 | 1 | 0 |
| usage/domain | 1 | 0 | 1 |
| kernel | 5 | 5 | 0 |
| ontology | 1 | 1 | 0 |
| apps/inventory | 7 | 0 | 7 |
| apps/inventory/cli | 2 | 0 | 2 |
| apps/model | 4 | 0 | 4 |

All 36 literals use one format, `@inventory/<package name>/<path>/<Name>`, with the real package name. The path is
the file path with its kind suffix in 27 (`packages/catalog/domain/src/Answer/Answerer.port.ts:86`
`"@inventory/catalog-domain/Answer/Answerer.port/Answerer"`), the file path without the suffix in 4
(`apps/model/src/Bindings.rules.ts:78` `"@inventory/model-app/Bindings/ModelWorkerName"`), and something else in 5
(`packages/catalog/domain/src/Actor/Session.middleware.ts:21` `"@inventory/catalog-domain/Actor/Session"`;
`apps/inventory/cli/src/App.service.ts:215` `"@inventory/app/cli/src/App.service/App"`, which includes `src`). The last
segment equals the class name in all 31 class sites.

## Named functions, spans, logs and metrics

- `Effect.fn`: 367 sites, all with a literal name; none unnamed, none composed. Formats: `Service.method` 226
  (`packages/access/domain/src/People/PeopleStore.port.ts:214` `"People.list"`), `dotted.lower.case` 49
  (`packages/access/host/src/Access.http.ts:40` `"identity.session"`), other dotted 92
  (`packages/catalog/domain/src/Import/commands/StageImport.command.ts:85` `"Import.StageImport"`;
  `packages/access/host/src/Access.http.ts:80` `"people.setRole"`; 19 with three segments such as
  `"journey.twoReviewers.signedIn"`). 33 names are used at more than one site (69 sites), mostly a port and its
  adapter sharing the span name (`"People.list"` in `PeopleStore.port.ts` and `packages/access/host/src/PeopleStore.adapter.ts`).
  By package: catalog/domain 140, catalog/host 71, apps/inventory/cli 48, access/host 34, catalog/web 15, access/domain 14,
  apps/inventory 12, access/web 8, review 6, apps/model 6, usage/domain 5, ontology 5, client 2, kernel 1.
- `Effect.fnUntraced`: 173 sites; it takes no name.
- `Effect.withSpan`: 2, both literal `Service.method` (`packages/access/web/src/Session/Session.runtime.ts:41`
  `"Session.loadDecoder"`, `packages/kernel/src/Agent.context.ts:48` `"Agent.run"`).
- `Effect.annotateLogs`/`annotateSpans`: 14 sites; 3 literal keys (`packages/client/src/Tab.atoms.ts:79` `"errorTag"`,
  `apps/inventory/src/web/lib/Failures.layer.ts:108` `"error.kind"`), 11 pass a value built elsewhere. The repository's
  `Span.before/after/note/line` helpers (from `@beep/observability`) take attribute records, not names, and were not
  counted as identity sites.
- `Metric`: 6 names, all literal `snake_case` (`packages/catalog/domain/src/Import/Import.metrics.ts:17` `"import_rows"`,
  `apps/inventory/src/server/Telemetry.metrics.ts:16` `"http_requests"`). Metric names follow OpenTelemetry naming,
  not module identity.

## HTTP and RPC

39 names, all literal camelCase: `HttpApi.make` 1, `HttpApiGroup.make` 7, `HttpApiEndpoint.*` 31. Example
`packages/access/contract/src/Access.contract.ts:40` `HttpApiGroup.make("identity")` and `:42`
`HttpApiEndpoint.get("session", "/session", ...)`. These names are the property paths of the derived client
(`client.identity.session`), so they are API surface, not module identity. No `Rpc.make` or `RpcGroup.make` in own
source; the two `RpcMiddleware.Service` keys are under services above.

## Other named things

- Cloudflare: `apps/model/src/ModelWorker.main.ts:69` `Cloudflare.Worker<ModelWorker>()("ModelWorker", ...)`,
  `apps/model/src/ConfirmPlanSweep.host.ts:155` `Cloudflare.Workflow<ConfirmPlanSweep>()("ConfirmPlanSweep", ...)`;
  workflow step names `Cloudflare.Workflows.task("expiry cutoff", ...)` (`ConfirmPlanSweep.host.ts:85`, 1 literal,
  2 variables). These names reach deployed bindings and stored workflow state.
- Storage keys: `packages/review/src/Grid/Density.atoms.ts:17` `Atom.kvs({ key: "review-density", ... })`; two more
  `Atom.kvs` calls take the key from a parameter or a spread (`packages/review/src/SavedProgress/SavedProgress.atoms.ts:32`,
  `packages/review/src/Kept/Kept.atoms.ts:22`). No `localStorage`/`sessionStorage` calls in own source.
- Atoms: 449 `Atom.*` calls, none takes a name (no `withLabel`).
- Config: 11 `Config.*("NAME")` keys, all environment variable names (`apps/inventory/src/server/Settings.config.ts:77`
  `Config.Boolean("AI_ENABLED")`). They name an outside contract, not a module.
- `@alchemy.run/domain` blocks (count only, for comparison): 110 `Domain.*` calls, 99 in `packages/catalog/domain`
  and 11 in `packages/usage/domain`, none elsewhere. By kind: Rejection 34, Event 21, Command 19, Query 6,
  Aggregate 5, Api 5, Decision 4, Projection 3, RequestContext 2, View 2, Policy 2, Saga 2, Model 2, Relation 2,
  Stream 1. Tests hold 35 more. Both packages that use `Domain.*` have no composer module.

## The composer's own segment is hand-written too

Every composer file begins with `const $I = $PkgId.create("<segment>")`, and that segment is typed by hand. Of the 169
`create` calls in own source:

| Segment | Count | Example |
| --- | --- | --- |
| a bare name that is not the file's | 92 | `packages/review/src/Region/values/Why.value.ts:17` `$ReviewId.create("ReviewRegion")` |
| the file path without its kind suffix | 39 | `packages/access/domain/src/Session/MemberDirectory.port.ts:31` `"Session/MemberDirectory"` |
| a path that is not the file's | 23 | `packages/access/contract/src/Session/values/TestAccount.value.ts:16` `"Session/SessionState"` |
| the file's basename | 13 | `packages/ontology/src/Graph.schema.ts:27` `"Graph"` |
| the file path with its kind suffix | 2 | `packages/access/domain/src/Access.memory.ts:26` `"Access.memory"` |

So the composer packages produce identifiers whose middle segment is a module group name (`ReviewRegion` covers 77
review files), a sibling's path, or the file's own path, by each author's choice. In the vendored tooling CLI the
dominant form is the file path with kind suffix (`packages/tooling/tool/cli/src/Repo.service.ts:37`
`$RepoCliId.create("Repo.service")`, 126 of 446 vendored `create` calls).

## Literal formats in use

| Kind | Format | Count |
| --- | --- | --- |
| Schema identifiers (classes, exports, locals, errors) | `BareName` | 344 |
| Schema identifiers | `@inventory/<pkg>/<path>/<Name>` | 11 |
| Schema identifiers | `@beep/<pkg>/...` | 1 |
| Service and reference keys | `@inventory/<pkg>/<path>/<Name>` | 36 |
| Composer output (for comparison) | `@beep/inventory/<area>/<layer>/<segment>/<Name>` | all 303 composer sites |
| `Effect.fn` and `withSpan` | `Service.method` / `dotted.lower` / other dotted | 228 / 49 / 92 |
| HTTP names | `camelCase` | 39 |
| Metrics | `snake_case` | 6 |
| Brands | `BareName` | 17 |

Bare names dominate schema identifiers and qualified names dominate service keys, because Effect requires a globally
unique service key while a schema identifier only shows up in messages and JSON Schema.

## Repository-wide table (own `src/`)

| Kind | Total | Via composer | Literal | Absent | Other |
| --- | --- | --- | --- | --- | --- |
| Schema classes (`S.Opaque`, `S.Class`, `Model.Class`) | 618 | 139 | 207 | 272 | |
| Exported non-class schemas | 395 | 118 | 128 | 149 | |
| Module-local top-level schemas | 277 | 52 | 19 | 206 | |
| Error classes (`S.TaggedError`) | 75 | 33 | 2 | 40 | |
| Brands (`S.brand`) | 17 | 0 | 17 | 0 | |
| Struct fields (excluding 204 tags) | 2,332 | 16 | 1,123 hand records | 1,193 | |
| Service and reference keys | 49 | 13 | 36 | 0 | |
| `Effect.fn` names | 367 | 0 | 367 | 0 | |
| `Effect.fnUntraced` | 173 | | | | takes no name |
| `Effect.withSpan` | 2 | 0 | 2 | 0 | |
| Log and span annotation keys | 14 | 0 | 3 | 0 | 11 indirect |
| Metric names | 6 | 0 | 6 | 0 | |
| HTTP API, group, endpoint names | 39 | 0 | 39 | 0 | |
| Worker, workflow and step names | 5 | 0 | 3 | 0 | 2 indirect |
| Storage keys (`Atom.kvs`) | 3 | 0 | 1 | 1 | 1 indirect |
| Config keys | 11 | 0 | 11 | 0 | |
| `Domain.*` blocks (lane 03) | 110 | | | | counted only |

Tests (`test/` of the same packages), for completeness: schema classes 127 (17 composer, 8 literal, 87 absent,
15 indirect), service keys 35 (6 composer, 29 literal: 27 `@inventory/<pkg>/test/<file>/<Name>`,
`packages/catalog/host/test/Answerer.test.ts:33`), `Effect.fn` 156 (154 literal, 52 of them bare camelCase such as
`packages/access/web/test/SignIn/SignIn.form.test.ts:425` `"signedInWith"`), error classes 28 (7 composer, 21 absent),
`Effect.fnUntraced` 2,047, `Domain.*` 35.

## The 15 worst files

Ranked by nominal sites (schema classes, exported schemas, errors, service keys) that are not composed. Every one of
them has zero composer sites. "Locals" are non-composed module-local schemas; "bare fields" are non-tag fields with no
key annotation.

| File | Not composed | Literal | Absent | Locals | Bare fields | `Effect.fn` |
| --- | --- | --- | --- | --- | --- | --- |
| packages/catalog/web/src/Draft.state.ts | 18 | 1 | 17 | 3 | 50 | 0 |
| packages/catalog/contract/src/Import/Import.rejection.ts | 17 | 8 | 9 | 0 | 9 | 0 |
| packages/catalog/host/src/internal/importRows.ts | 15 | 0 | 15 | 2 | 27 | 0 |
| packages/catalog/host/src/ImportStore.adapter.ts | 14 | 0 | 14 | 5 | 56 | 6 |
| packages/client/src/SayError.rules.ts | 11 | 0 | 11 | 8 | 10 | 0 |
| packages/catalog/domain/src/Review/Review.rules.ts | 11 | 11 | 0 | 2 | 41 | 0 |
| packages/catalog/domain/src/internal/memoryRows.ts | 11 | 11 | 0 | 0 | 81 | 0 |
| packages/catalog/host/src/ImportBatchStore.adapter.ts | 10 | 0 | 10 | 0 | 33 | 8 |
| packages/catalog/domain/src/Import/values/ConfirmPlanHistory.value.ts | 9 | 7 | 2 | 0 | 0 | 0 |
| packages/catalog/domain/src/values/LevelState.value.ts | 9 | 8 | 1 | 0 | 21 | 0 |
| packages/catalog/contract/src/Staging/Upload.payload.ts | 8 | 6 | 2 | 1 | 5 | 0 |
| packages/catalog/web/src/internal/QueuedReviewAct.schema.ts | 8 | 0 | 8 | 1 | 7 | 0 |
| packages/catalog/contract/src/Assistant/values/ViewChange.value.ts | 8 | 0 | 8 | 0 | 6 | 0 |
| packages/catalog/web/src/Upload.state.ts | 8 | 1 | 7 | 0 | 0 | 0 |
| packages/catalog/host/src/ItemStore.adapter.ts | 7 | 0 | 7 | 9 | 34 | 9 |

`packages/catalog/contract/src/Catalog.contract.ts` (28 non-composed names) and
`packages/access/contract/src/Access.contract.ts` (11) would top the list if HTTP names counted; they are left out
because HTTP names are client property paths.

## Vendored packages, briefly

The `@beep/*` packages (16 with a `src/`, including the repository-owned `@beep/infra` and `@beep/repo-cli`): 1,017
nominal sites, 989 composed (97%), 10 literal, 18 absent. Schema classes 475 of 487 composed, exported schemas 439 of
447, errors 52 of 54, service keys 23 of 29 (the 6 literals mirror the composer's format by hand:
`packages/infra/src/Inventory.stack.ts:92` `"@beep/infra/Inventory.stack/GivenSignInSecret"`). `Effect.fn`: 423 sites,
422 literal. Struct fields: 1,151 hand records, 505 absent, 0 composer. `@beep/repo-cli` alone has 595 of 607 nominal
sites composed, which shows the composer working at volume when every file starts with `const $I = ...create(...)`.

## What I did not check

- Types. The census is syntactic: a `const` whose initializer does not start at `S.*`, `LiteralKit` or carry a schema
  `annotate`/`pipe` step is not seen as a schema, and a variable holding a composer string counts as "indirect".
  Schemas nested inside expressions (a union member written inline) are not counted as declarations.
- Whether a composer's identifier is unique across the repository, or whether a literal collides with a composer
  output; only exact duplicates among literal schema identifiers were checked (3).
- The `identifier` and `description` inside `@alchemy.run/domain` blocks (lane 03), `Model.Class` field annotations,
  `HttpApiSchema` annotations on endpoint payloads, and `S.Class`-style statics such as `.annotate` added after a class
  is declared.
- Non-TypeScript files (`.mjs`, JSON, `wrangler.jsonc`), `scratchpad/`, and `packages/patches`.
- What `title`, `schemaId`, `iri` and `curie` the composer adds at run time, beyond one evaluation that printed
  `identifier`, `title` and `description` for `$AccessWebId.create("Access.runtime").annote("Foo", ...)`.
- Whether the hand-written `_tag`, brand and HTTP names could be derived without changing wire formats or stored data.

## What this means for the redesign

1. **Adoption is a per-package switch.** No package is half-migrated file by file; a package either has
   `internal/identity.ts` and uses it everywhere, or has none. The cheapest enforcement is a law that every
   `@inventory/*` package has the composer module, then a law per site kind. The ten packages without one hold 823
   of the 1,137 nominal sites (catalog alone 713); the other 11 non-composed sites are the exceptions listed under
   "Packages: fully, partly, not at all".
2. **Pick the format before migrating 834 sites.** Three schemes are live: the composer's
   `@beep/inventory/access/web/<segment>/<Name>`, the hand-written service keys' `@inventory/<package-name>/<path>/<Name>`
   (36 sites, uniform), and bare `Name` for 344 schema identifiers. Options:
   - (a) Make the composer emit `@inventory/<package-name>/<module path>/<Name>`, derived from the package name. This
     matches every hand-written service key already, so those 36 keys can switch to the composer with no change in
     value, and it removes the `Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("web").$WebId`
     chain: the root is one call with the package name.
   - (b) Keep the composer's current `@beep/inventory/...` output and rewrite the 36 literal keys; every key changes.
   - (c) Bare names for schemas and qualified keys only for services. This is what catalog does by hand today, and it
     already produced three duplicate identifiers.
3. **Derive the middle segment from the file, or drop it.** 92 of 169 `create` segments name something other than the
   file, and 23 name a sibling's path. If the segment is the module path, the composer can take `import.meta` or a
   law can check it against the file path; if it is a free group name (`ReviewRegion`), say so and stop checking it.
   Either way a law needs one rule to check.
4. **Collapse the repeated words.** A composer error writes its name in the class, the first-call identifier, the
   `_tag` and the annotation segment (21 errors do all four). A schema with a brand writes it in `S.brand` and in
   `annoteSchema`. One helper that takes the name once (for example `$I.error("PersonNotFound", fields, { description })`
   giving the class, `_tag` and annotation) would remove most hand-written strings in the composer packages.
5. **Decide what is out of scope.** HTTP names (39), metric names (6), config keys (11) and Cloudflare binding names (2)
   name outside contracts (client paths, OpenTelemetry, environment, deployed resources). A law that forced them
   through the composer would change wire or deployment names. Recommend excluding them explicitly.
6. **Span names are the largest untouched kind.** 367 `Effect.fn` names, all literal, in three formats, with 33 names
   shared between a port and its adapter. Options: a composer method that yields `Service.method` from the service's
   identity (`$I.fn("list")` inside `PeopleStore`), or a law that only fixes the format (`Service.method`) and leaves
   the string literal. The former ties span names to service identity; the latter is cheaper and keeps grep-ability.
7. **Field keys need a decision, not a migration.** 1,123 fields use `S.annotateKey({ description })`, which the
   standard allows, and only 16 use `$I.annoteKey`. Keys get their identity from the parent struct, so a field-level
   identifier adds little. Options: drop `annoteKey` from the composer and keep `S.annotateKey` as the one form, or
   require `$I.annoteKey` everywhere (1,139 edits). The 1,193 bare fields are a separate question (description
   coverage), mostly references to already-annotated schemas and database row structs.
8. **"Absent" is mostly "description without identifier".** 246 of 272 unannotated classes and 114 of 149 unannotated
   exports already have a description. A composer call that takes the name and the description together
   (`$I.annoteSchema("Name", { description })`) is a mechanical rewrite of `.annotate({ description })` once the name
   is known; the class or constant name is the obvious default, which an AST codemod can supply.
