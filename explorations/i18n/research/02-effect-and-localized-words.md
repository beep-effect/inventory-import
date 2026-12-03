---
type: Research
title: "Effect v4 and localized words: Schema issues, annotations, OpenAPI and where a locale travels"
description: "A reading of Effect 4.2.0's SchemaIssue formatter hooks, message and documentation annotations, JSON Schema and OpenAPI generators, HttpApi middleware, effect/cli output and Context references, set against how this repository words failures, schemas, OpenAPI and the ontology today, with three candidate shapes for localized words and the choices they leave for Benjamin."
from: explorations/i18n
---

# Effect v4 and localized words

## What was read

The Effect source is the reference checkout at `~/YeeBois/references/effect/effect`, branch `main`, commit
`07c9262e73e9e594838d60426f441da52d0b3d93` (2026-12-03), `packages/effect/package.json` version `4.2.0`. That is the
version this repository pins (`package.json`, catalog entry `"effect": "4.2.0"`). The checkout's remote is the fork
`git@github.com:beep-effect/effect.git`, so every Effect citation below is a path and line in that checkout, written
`effect:<path>:<line>` for `~/YeeBois/references/effect/effect/packages/effect/<path>`. Whether the upstream
`Effect-TS/effect` tag 4.2.0 holds the same lines: Not verified. This repository also carries patches over its
dependencies (`packages/patches/`); whether any of them touches Schema: Not verified.

Three claims were run, not only read: a throwaway probe (never committed) ran the checkout's TypeScript sources with
bun and printed what the Standard Schema formatter returns with and without hooks, what a function-valued `message`
annotation does, and what `toJsonSchemaDocument` does with a non-string `title` and a custom `x-` key. Its output is
quoted where it settles a point.

This repository's code was read in the worktree
`.claude/worktrees/i18n-exploration` at `942b3b18a`; paths below are relative to it.

## Findings in one table

| Question | Answer from the source | Where |
| --- | --- | --- |
| What a `LeafHook` receives and returns | One `Leaf` issue (`InvalidType`, `InvalidValue`, `MissingKey`, `UnexpectedKey`, `Forbidden`, `OneOf`); returns `string` | `effect:src/SchemaIssue.ts:111`, `:1142` |
| What a `CheckHook` receives and returns | One `Filter` issue; returns `string`, or `undefined` to fall back | `effect:src/SchemaIssue.ts:220`, `:1234` |
| Does a hook see the path | No. The path is built by the walker and added after the hook returns | `effect:src/SchemaIssue.ts:1341-1375` |
| Per call or global | Per formatter: `makeFormatterStandardSchemaV1({ leafHook, checkHook })` builds a new formatter each call; no global registry | `effect:src/SchemaIssue.ts:1303-1310` |
| Does a `message` annotation beat a custom hook | No, at this commit. The annotation is read inside `defaultLeafHook` / `defaultCheckHook`; a custom hook replaces them and the annotation is never consulted | `effect:src/SchemaIssue.ts:1185-1187`, `:1258`, `:1373`; probe |
| Can a `message` annotation be a function | Its type is `string`; at format time a non-string is ignored (`typeof message === "string"`) and the default English sentence is used | `effect:src/Schema.ts:18857`, `effect:src/SchemaIssue.ts:1462-1478`; probe |
| Message parameters of built-in checks | No `meta` annotation any more: each check carries `representation: { id: "effect/schema/<name>", payload }` | `effect:src/Schema.ts:8488-8519`, `effect:src/SchemaRepresentation.ts:28-38` |
| What crosses the wire | `StandardSchemaV1FailureResult`: `{ issues: [{ message: string, path?: [...] }] }`, words only, no code or parameters | `effect:src/Schema.ts:10515-10540` |
| `title` / `description` / `examples` into JSON Schema | Copied only when a string (`title`, `description`) or JSON (`examples`); anything else is dropped silently | `effect:src/internal/schema/toJsonSchemaDocument.ts:26-63`; probe |
| Custom annotation into JSON Schema | Yes, a JSON value under a key the `includeAnnotationKey` predicate accepts | `effect:src/Schema.ts:17986`; probe |
| OpenAPI override | `OpenApi.Override` (merge) and `OpenApi.Transform` (function over the whole spec) on the Api, a group or an endpoint, fixed when the Api is built; `fromApi` caches per Api object and options object | `effect:src/http-api/OpenApi.ts:136`, `:169`, `:200-230`, `:312-326`, `:704-712` |
| Typed custom annotations | Yes, by `declare module "effect/Schema" { namespace Annotations { interface Annotations { ... } } }` | `effect:src/Schema.ts:18736-18779` |
| A locale service in Effect | None. No `Locale` service, no Accept-Language parsing outside the bundled Scalar page | `rg` over `effect:src`; only `effect:src/http-api/internal/httpApiScalar.ts` mentions `accept-language` |
| CLI help words | `CliOutput.Formatter` is a `Context.Reference`, replaceable per run by `CliOutput.layer`; descriptions are plain strings | `effect:src/cli/CliOutput.ts:57`, `:356`, `:436`; `effect:src/cli/HelpDoc.ts:71` |

## 1. The formatter hooks, exactly

### What they receive

`LeafHook` is `(issue: Leaf) => string` (`effect:src/SchemaIssue.ts:1142`). `Leaf` is the union of six issues
(`effect:src/SchemaIssue.ts:111-117`). `CheckHook` is `(issue: Filter) => string | undefined`
(`effect:src/SchemaIssue.ts:1234`). What each issue carries, which is all a hook can choose words from:

| Issue | Fields besides `_tag` and the optional `input` | Defined |
| --- | --- | --- |
| `InvalidType` | `ast: SchemaAST.AST` (its annotations, `identifier` among them) | `effect:src/SchemaIssue.ts:672` |
| `InvalidValue` | `annotations: Schema.Annotations.Issue \| undefined` (`expected`, `message`, open) | `effect:src/SchemaIssue.ts:753`; `effect:src/Schema.ts:19199-19208` |
| `MissingKey` | `annotations: Schema.Annotations.Key<unknown> \| undefined` (the key's own annotations, no `ast`) | `effect:src/SchemaIssue.ts:458` |
| `UnexpectedKey` | `ast: SchemaAST.AST` (of the struct) | `effect:src/SchemaIssue.ts:516` |
| `Forbidden` | `annotations: Schema.Annotations.Issue \| undefined` | `effect:src/SchemaIssue.ts:847` |
| `OneOf` | `ast: SchemaAST.Union`, `successes: ReadonlyArray<SchemaAST.AST>` | `effect:src/SchemaIssue.ts:1003` |
| `Filter` (check hook) | `filter: SchemaAST.Filter<unknown>` (its `annotations`, with `representation`), `issue: Issue` | `effect:src/SchemaIssue.ts:220` |

`input` is present only when the parse ran with `{ reportInput: true }` (`effect:SCHEMA.md` section "Reporting
Rejected Inputs", around line 6555). A hook therefore names a field only through annotations: a `MissingKey` knows
its key only if the key was annotated (`annotateKey`), and nothing tells a hook the path it sits at, because
`toDefaultIssues` adds `path` around the hook's return value (`effect:src/SchemaIssue.ts:1341-1375`).

### Per call, not global

There is no registered default. `makeFormatterStandardSchemaV1(options)` closes over the two hooks it is given, falling
back to `defaultLeafHook` and `defaultCheckHook` (`effect:src/SchemaIssue.ts:1303-1310`). `Schema.toStandardSchemaV1`
takes the same two hooks and builds its formatter once, when the Standard Schema is made
(`effect:src/Schema.ts:1397-1406`, `effect:src/internal/schema/standardSchema.ts:22-35`). A locale can therefore be
chosen per request or per render by building the formatter for that locale, but anything Effect formats on its own
uses the English default and takes no hooks:

| Effect's own formatting | Hooks | Where |
| --- | --- | --- |
| `SchemaError.message` (and its `toJSON`) | none, `defaultFormatter` | `effect:src/Schema.ts:1232-1240` |
| `Brand` errors' message | none | `effect:src/Brand.ts:138` |
| RPC server encode failures | none | `effect:src/rpc/RpcServer.ts:902`, `:1077` |
| `HttpApiMiddleware.ProblemDetails` issues (with `includeDetails`) | none, a module-level formatter | `effect:src/http-api/HttpApiMiddleware.ts:558-570` |

The last one can be replaced: `layerSchemaErrorTransform` lets the app turn an `HttpApiSchemaError` into its own
response (`effect:src/http-api/HttpApiMiddleware.ts:494`), and `ProblemDetails` is itself built on it (`:594`).

### Precedence: the documentation says one thing, the code another

`SCHEMA.md` says "If a schema has a `message` annotation, it will take precedence over any formatter hook"
(`effect:SCHEMA.md`, section "Customizing messages", around line 6670). The code does not do this once a hook is
passed. `findMessage`, the function that reads `message`, `messageMissingKey` and `messageUnexpectedKey`
(`effect:src/SchemaIssue.ts:1462-1478`), is called from `defaultLeafHook` (`:1186`) and `defaultCheckHook` (`:1258`);
the walker calls whichever hook it was given (`:1373`, and `getFilterMessage` at `:1332-1339`). Only an `AnyOf` with
no inner issues reads the annotation itself (`:1366-1370`). The probe confirms it:

```text
{} default: [{"path":["name"],"message":"ANNOT missing"},{"path":["qty"],"message":"Missing key"}]
{} hooks:   [{"path":["name"],"message":"HOOK leaf MissingKey"},{"path":["qty"],"message":"HOOK leaf MissingKey"}]
{"name":"ab","qty":20} hooks:   [{"path":["name"],"message":"HOOK check {\"id\":\"effect/schema/isMinLength\",\"payload\":{\"minLength\":3}}"}, ...]
```

So a localizing hook must read the annotations itself, and `findMessage` is not exported. Where an annotation and a
hook disagree, the app decides the order in its own hook.

`messageMissingKey` is read only for `MissingKey`, `messageUnexpectedKey` only for `UnexpectedKey`, and `message`
for every other issue (`effect:src/SchemaIssue.ts:1470-1476`). `messageMissingKey` sits on the key annotations
(`Annotations.Key`, `effect:src/Schema.ts:18830-18835`), `message` and `messageUnexpectedKey` on the schema
(`Annotations.Bottom`, `:18845-18862`), and a check's `message` on the filter (`Annotations.Filter`, `:19023`).

### Not a function

All three are typed `string | undefined` (`effect:src/Schema.ts:18834`, `:18857`, `:18861`, `:19023`), and the
reader keeps a value only when `typeof message === "string"` (`effect:src/SchemaIssue.ts:1477`). `SCHEMA.md` says
inline messages "can either be plain strings or functions that return strings" (section "Inline custom messages",
around line 6740); the probe passed a function and got Effect's default instead:

```text
fn annotation: [{"path":[],"message":"Expected string"}]
```

The i18next example in `SCHEMA.md` calls `t(...)` while the schema is defined, so its words are fixed in whatever
language i18next held when the module loaded; it does not change per request. A message evaluated at format time
exists elsewhere in Effect: `effect/ui`'s `Validation` takes `RuleMessage<A> = string | ((value: A) => string)`
(`effect:src/ui/Validation.ts:69`, `:92`), but that is its own rule system, not Schema.

### The parameters of a built-in check

The `SCHEMA.md` example reads `issue.filter.annotations?.meta` and switches on `meta._tag === "isMinLength"`
(section "Using hooks to translate common messages"). At this commit no check sets `meta`; a search for
`"isMinLength"` as a tag finds nothing. Each check instead sets
`representation: { id: "effect/schema/<name>", payload }` (`RepresentationAnnotation`,
`effect:src/SchemaRepresentation.ts:28-38`), plus an English `expected` string such as
`a value with a length of at least ${minLength}` (`effect:src/Schema.ts:8497-8501`). The `payload` is the message's
parameters. Every id and payload found:

| Check | `representation.id` | `payload` | Line |
| --- | --- | --- | --- |
| `isTrimmed` | `effect/schema/isTrimmed` | `null` | `effect:src/Schema.ts:6911` |
| `isPattern` | `effect/schema/isPattern` | `{ source, flags }` | `effect:src/SchemaAST.ts:4335` |
| `isStringFinite` / `isStringBigInt` / `isStringSymbol` | `effect/schema/isStringFinite` etc. | `null` | `effect:src/SchemaAST.ts:5064`, `:5099`, `:5155` |
| `isUUID` | `effect/schema/isUUID` | `{ version }` (or `null`) | `effect:src/Schema.ts:7060` |
| `isGUID`, `isULID`, `isAscii`, `isBase64`, `isBase64Url` | `effect/schema/<name>` | `null` | `:7101`, `:7138`, `:7182`, `:7217`, `:7257` |
| `isStartingWith` / `isEndingWith` / `isIncluding` | `effect/schema/<name>` | `{ startsWith }` / `{ endsWith }` / `{ includes }` | `:7301`, `:7334`, `:7368` |
| `isUppercased`, `isLowercased`, `isCapitalized`, `isUncapitalized` | `effect/schema/<name>` | `null` | `:7401`, `:7434`, `:7469`, `:7504` |
| `isFinite` | `effect/schema/isFinite` | `null` | `effect:src/SchemaAST.ts:4260` |
| `isGreaterThan` / `isGreaterThanOrEqualTo` | `effect/schema/<name>` | `{ exclusiveMinimum }` / `{ minimum }` | `:7783`, `:7813` |
| `isLessThan` / `isLessThanOrEqualTo` | `effect/schema/<name>` | `{ exclusiveMaximum }` / `{ maximum }` | `:7843`, `:7873` |
| `isBetween` | `effect/schema/isBetween` | `{ minimum, maximum, exclusiveMinimum?, exclusiveMaximum? }` | `:7919` |
| `isMultipleOf` | `effect/schema/isMultipleOf` | `{ divisor }` | `:7961` |
| `isInt` | `effect/schema/isInt` | `null` | `:7994` |
| `isInt32`, `isUint32` | none of their own: a `FilterGroup` of `isInt` and `isBetween`, with `expected` only | — | `:8071-8082`, `:8103` |
| `…Date` (5 checks) | `effect/schema/isGreaterThanDate` etc. | `{ exclusiveMinimum }`, `{ minimum }`, … with the date encoded | `:8145-8289` |
| `…BigInt` (5 checks) | `effect/schema/isGreaterThanBigInt` etc. | as for numbers, encoded | `:8317-8446` |
| `isMinLength` / `isNonEmpty` | `effect/schema/isMinLength` | `{ minLength }` | `:8499` |
| `isMaxLength` / `isBetweenLength` | `effect/schema/<name>` | `{ maxLength }` / `{ minimum, maximum }` | `:8573`, `:8627` |
| `isMinCodePoints` / `isMaxCodePoints` / `isBetweenCodePoints` | `effect/schema/<name>` | `{ minCodePoints }` / `{ maxCodePoints }` / `{ minimum, maximum }` | `:8683`, `:8721`, `:8765` |
| `isMinSize` / `isMaxSize` / `isBetweenSize` | `effect/schema/<name>` | `{ minSize }` / `{ maxSize }` / `{ minimum, maximum }` | `:8819`, `:8859`, `:8903` |
| `isMinProperties` / `isMaxProperties` / `isBetweenProperties` | `effect/schema/<name>` | `{ minProperties }` / `{ maxProperties }` / `{ minimum, maximum }` | `:8946`, `:8988`, `:9037` |
| `isPropertyNames`, `isUnique`, `isUniqueKey` | `effect/schema/<name>` | `null` | `:9094`, `:9127`, `:9160` |
| `is…BigDecimal` (5 checks) | Not verified (exported at the end of the `is*` list; their ids were not read) | — | — |

The payload is JSON (`Schema.Json`), so numbers that are not finite are encoded (`encodeNumberPayload`,
`effect:src/Schema.ts:7784`); how a date is encoded in its payload: Not verified. A check this repository writes
itself has no `representation` unless it is given one, and then only its own `message` or `expected` can be read.

### The wire

`Schema.StandardSchemaV1FailureResult` is `{ issues: [{ message: string, path?: (PropertyKey | { key })[] }] }`
(`effect:src/Schema.ts:10515-10540`). It carries finished words and nothing a second locale could be made from. A
failure that must be said in the reader's language therefore crosses either already worded in that language (the
server knows the locale) or as a code with parameters in a schema of the app's own.

## 2. Annotations into JSON Schema and OpenAPI

### JSON Schema

`collectJsonSchemaAnnotations` copies `title`, `description`, `format`, `contentEncoding` and `contentMediaType` only
when each is a string, `readOnly` / `writeOnly` when boolean, and `default`, `examples` and `contentSchema` only when
JSON (`effect:src/internal/schema/toJsonSchemaDocument.ts:26-51`). With `generateDescriptions: true` an absent
`description` is filled from the English `expected` (`:41-44`). Any other key is copied when it is JSON and the
caller's `includeAnnotationKey(key)` accepts it (`:53-61`; the option at `effect:src/Schema.ts:17986`). The probe:

```text
{"type":"object","properties":{"a":{"type":"string","description":"Eng","x-i18n":{"key":"item.a"}}}, ...}
```

A non-string `title` vanished without a word; an `x-i18n` object came through. The generator has no hook for
substituting text per locale; a locale's text is either already in the annotation or put in by a pass over the
generated document.

### OpenAPI

`OpenApi.annotations({ title, description, summary, override, transform, ... })` builds a `Context` of annotation
services (`effect:src/http-api/OpenApi.ts:200-230`). `Override` merges an object into the generated node; `Transform`
is `(openApiSpec) => openApiSpec`, applied to the Api, a group or an endpoint (`:136`, `:169`; applied at `:409-417`,
`:659-667`, `:704-712`). `fromApi(api, options)` caches by the identity of the options object and then of the Api
(`:312-326`), and its options add only reference policy and `includeAnnotationKey` (`FromApiOptions`, `:239-241`).
A transform takes no locale argument. A document per locale is therefore one of: generate the English document once
and run a pure locale pass over a copy; or build one Api value per locale, each with its own `Transform`, so the
cache holds one document each.

This repository already corrects its generated document with an `OpenApi.Transform` on the Api
(`apps/inventory/src/api/v1/Document.rules.ts`, opening comment). Its schemas are annotated through the identity
composer `$I` (`packages/foundation/modeling/identity/src/Id.ts`), which writes a stable `identifier` on every
annotated schema and derives a `title` from it unless one is given (`Id.ts:84-88`, `:850-862`). That identifier is a
ready-made key for a schema's words: `(identifier, "description")` names one string without anyone writing a key.

### Typed custom annotations

`Schema.Annotations.Annotations` is an open interface (`readonly [x: string]: unknown`) that a module augments
(`effect:src/Schema.ts:18736-18781`, the example at `:18754-18768` adds a typed `version`). An augmented key is then
type-checked wherever `annotate`, `annotateKey` or a check's annotations accept it, and read back with
`Schema.resolveAnnotations` (same example). An annotation can therefore hold a typed message key or a descriptor, but
Effect's own formatter and JSON Schema writer will not read it: the app's hook and document pass must.

## 3. Where a locale could travel

Effect has no locale service and no Accept-Language parser (search above). The parts it does have:

| Seam | What Effect gives | Where |
| --- | --- | --- |
| A request-scoped value | `Context.Service` (required, in `R`) and `Context.Reference` (has `defaultValue`, never in `R`) | `effect:src/Context.ts:347-352`, `:1568-1575` |
| Per-request provision on the server | `HttpApiMiddleware.Service<Self, { provides, requires }>` | `effect:src/http-api/HttpApiMiddleware.ts:300-320`; this repo's `Identity` provides `CurrentActor` the same way (`packages/kernel/src/Identity.middleware.ts:23-26`) |
| Schema decode failures in the answer | `layerSchemaErrorTransform` | `effect:src/http-api/HttpApiMiddleware.ts:494` |
| Dates in a locale | `DateTime.format…` options take `locale` | `effect:src/DateTime.ts:2595-2700` |
| CLI words | `CliOutput.Formatter` reference, `CliOutput.layer(formatter)` | `effect:src/cli/CliOutput.ts:356`, `:436`, `:548` |

The browser sends an `Accept-Language` header with each request from the person's language settings
(https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Accept-Language; not re-read in this session).
A middleware can read it from the request, match it against the locales the app has, and provide the result; the
member's own saved choice, if there is one, would beat the header. In the browser the same value would be an atom
(the repository's state rule: `CLAUDE.md`, "UI, in short") read by every place that formats.

The choice between `Context.Service` and `Context.Reference` is a type-check choice. A `Service` puts the locale in
every handler's `R`, so a handler that words something without a provided locale does not compile. A `Reference`
defaults to English and never shows in `R`, so a forgotten provision silently says English. The repository already
uses `Context.Reference` for optional runtime values (`apps/model/src/Bindings.rules.ts:67`,
`apps/inventory/src/server/RequestTelemetry.service.ts:54`).

## 4. Where this repository words things today

| Surface | Today | Where |
| --- | --- | --- |
| Schema issues in forms | One module-level Standard Schema formatter, no hooks: English defaults plus the schemas' `message` annotations | `packages/foundation/ui-system/form/src/Form.runtime.ts:72` |
| Field sentences | `message` / `messageMissingKey` annotations hold the person's English sentence (37 `messageMissingKey` in source) | e.g. `packages/access/web/src/People/AddPerson.form.ts:37-59`, `packages/catalog/contract/src/Item/values/ItemFields.value.ts:88` |
| Failures | 177 `S.TaggedError` classes; some carry the person's sentence as data across the wire (`reason: Sentence`) | `packages/kernel/src/AccessError.errors.ts` (`NotSignedIn.reason`), `packages/kernel/src/Text.schema.ts:50` |
| Failures into words | `sayError`, one place, English literals, plus a server's `reason` and the model's installed sentences | `packages/client/src/SayError.rules.ts:36-140`, `SayError.runtime.ts` |
| Schema descriptions | 6,885 `description:` occurrences in source `.ts` files outside tests; 87 `*.schema.ts` files | counted with `rg` over `packages` and `apps` |
| OpenAPI | Generated from the HttpApi contract, corrected by `OpenApi.Transform` | `apps/inventory/src/api/v1/Api.contract.ts`, `Document.rules.ts` |
| Ontology labels | One `prefLabel`, `altLabels` and `definition` per term, written with the constant `language = "en"`; decision 11 chose English | `packages/ontology/src/Project.rules.ts:127-184`; `explorations/erp-ontology/DECISIONS.md` decision 11 |
| Ontology text node | Already holds any lower-case BCP 47-like tag (`/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/`) | `packages/ontology/src/Graph.schema.ts:79-90`, `text` at `:188-195` |
| Numbers | `Intl.NumberFormat("en-US")` in screens and sentences; `Intl.NumberFormat()` (browser default) in others | `packages/review/src/Region/ReviewRegion.component.tsx:120`, `packages/catalog/web/src/ReviewStep.screen.tsx:118`, `packages/catalog/web/src/ItemsPage.screen.tsx:120`, and the rest found by `rg "Intl\.[A-Za-z]+\("` |
| Dates | `Intl.DateTimeFormat(undefined, …)` (browser default) and one `"en-US"` | `packages/foundation/ui-system/ui/src/Dates.rules.ts:11-41`, `packages/foundation/ui-system/ui/src/components/data-table/format.ts:20` |

Two of the `en-US` formatters are not display: `SheetLayout.rules.ts:77` writes a stored number as plain text, and
`CellReading.rules.ts:207` words a count inside a reason that is stored with the row
(`packages/catalog/domain/src/Reading/SheetLayout.rules.ts`, `packages/catalog/domain/src/Review/CellReading.rules.ts`).
A stored reason worded at import time is in one language forever; a reason stored as a code with parameters can be
worded in whoever reads it later. That is a surface the capture does not name: the import's held-row reasons, the
Activity log and the downloadable left-out file all keep words that outlive the request
(`CLAUDE.md`, "Rules for an import"). A second one is the file's own locale: "1.234,56" in a German workbook is read
by the file's convention, never by the viewer's, so the reader's number parsing must not follow the display locale.

beep-effect has no internationalization layer: a search of its packages, standards and goals for i18n libraries and
"i18n" / "locale" finds only locale-independent case folding (`~/YeeBois/projects/beep-effect/packages/party/domain/src/values/Identifier/Identifier.model.ts:177`)
and a `locale` column default in a test (`packages/ecosystem/effect-drizzle/test/perf.consumer.ts:34` there).

## 5. Three candidate shapes

Outlines only, schema first and then the service contract, in this repository's import style
(`docs/standards/effect-imports.md`) and schema rules (`docs/standards/schema-first.md`, SF-6 and SF-9). None is
built; the names are placeholders.

### Shape A: a failure is a code with typed parameters; words are chosen at the edge

The data model says what went wrong, never in which words. Each kind of failure or issue is a case of a tagged union
whose fields are its parameters; a `Words` service for the request's locale turns a case into a sentence.

```ts
import * as Context from "effect/Context"
import * as HashMap from "effect/HashMap"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

const LocaleTag = LiteralKit(["en", "en-gb", "es-es", "es-mx", "pt-br"])
export type LocaleTag = typeof LocaleTag.Type

const SaidKind = LiteralKit(["tooShort", "missingKey", "notSignedIn"])
class TooShort extends S.Opaque<TooShort, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("tooShort"), minLength: S.Int }).pipe(
    $I.annoteSchema("TooShort", { description: "A value shorter than its least length" })
  )
) {}
// MissingKey, NotSignedIn likewise, each with its own parameters
export const Said = SaidKind.mapMembers(() => Tuple.make(TooShort, MissingKeySaid, NotSignedInSaid)).pipe(
  S.toTaggedUnion("kind"),
  $I.annoteSchema("Said", { description: "What to say, without its words" })
)

/** On the wire, in place of StandardSchemaV1FailureResult: the case and where it sits. */
class SaidAt extends S.Opaque<SaidAt, { readonly brand: unique symbol }>()(
  S.Struct({ said: Said, path: S.Array(S.Union([S.String, S.Finite])) }).pipe(
    $I.annoteSchema("SaidAt", { description: "One thing to say about one place in what was sent" })
  )
) {}

/** The locale of this request or this page. A Service, so a handler that words something must be given one. */
export class CurrentLocale extends Context.Service<CurrentLocale, LocaleTag>()($I`CurrentLocale`) {}

/** One locale's words: a sentence for every case, typed by the case's own parameters. */
export type Catalog = { readonly [K in Said["kind"]]: (said: Extract<Said, { readonly kind: K }>) => string }

export class Words extends Context.Service<Words, {
  readonly say: (said: Said) => string
  readonly number: (value: number) => string
}>()($I`Words`) {}
// Words' layer reads CurrentLocale and a HashMap.HashMap<LocaleTag, Catalog>
```

A `CheckHook` maps `filter.annotations.representation.id` to a case (`effect/schema/isMinLength` with `{ minLength }`
becomes `TooShort`); a `LeafHook` maps the six leaf tags. The hook and `Words` meet in one place: the formatter built
per locale.

What the type-check enforces: a catalog for a locale that lacks a case, or words that read a parameter the case does
not have, does not compile (`Catalog` is a mapped type over `Said["kind"]`); adding a case breaks every catalog until
it is worded; with `CurrentLocale` as a `Service`, wording without a locale does not compile. What it cannot enforce:
that a check's `representation.id` is mapped (the id is a `string`), and that a schema with an English `message`
annotation is not bypassing the catalog; a law (`bun run beep laws …`) would have to.

Cost: every `reason: Sentence` failure (`packages/kernel/src/AccessError.errors.ts`) and every `message` /
`messageMissingKey` annotation moves into the catalog; the wire contract changes for clients that read `reason`.

### Shape B: an annotation carries a typed message key

Schemas keep their annotations but point at words instead of holding them, through an augmented annotation.

```ts
declare module "effect/Schema" {
  namespace Annotations {
    interface Annotations {
      readonly words?: WordsKey | undefined
      readonly wordsMissingKey?: WordsKey | undefined
    }
  }
}

/** Every key, generated from the English catalog so a key that is not in it does not compile. */
export const WordsKey = LiteralKit(englishKeys)
export type WordsKey = typeof WordsKey.Type
```

A locale's hook reads `ast.annotations.words`, `annotations.wordsMissingKey` or `filter.annotations.words`, then the
catalog; JSON Schema carries the key with `includeAnnotationKey: (key) => key === "x-words"`, and a pass over the
OpenAPI document swaps `description` for the locale's text.

What the type-check enforces: a key that is not in the English catalog; with each locale typed
`HashMap.HashMap<WordsKey, string>` built from a record over `WordsKey`, a missing translation. What it cannot
enforce: the parameters a key's sentence needs (keys are strings; parameters must come from the check's
`representation.payload`), and that a schema with `words` does not also keep an English `message` that a default
formatter would show. Effect's own formatters (`SchemaError.message`, `ProblemDetails`) ignore `words` and stay
English.

Cost: 6,885 descriptions would need keys, or keys only where a person reads the words (field sentences, OpenAPI),
which splits the rule.

### Shape C: the English annotation is the source; a command extracts it

Nothing in the schemas changes. A `beep words extract` command (an `effect/cli` command, per
`docs/standards/commands-only.md`) walks each package's exported schemas, the HttpApi's generated OpenAPI document,
the ontology vocabulary and the UI word tables, and writes an English catalog keyed by
`(identifier, slot)`: `("@inventory/kernel/AccessError/NotSignedInCause", "description")`, using the identifier the
`$I` composer already writes. Translations (by a service or a model) fill the other locales; a changed English text
marks its translations stale. At run time a hook and a document pass look up `(identifier, slot)` for the locale and
fall back to the English annotation.

What the type-check enforces: nothing new at compile time; the English text stays where it is written and read. A
law enforces the rest: every annotated schema has an identifier (the `$I` composer already gives one), every key in
English has a row in each shipped locale, no row is stale. Keys of schemas annotated without `$I` (plain
`S.annotateKey({ description })` on a struct field, as `packages/kernel/src/AccessError.errors.ts` does) would need
a path-based key, which moves when a field is renamed.

Cost: the least change to code; the most to tooling. Parameters still need Shape A's treatment for failures, since an
English sentence with a number in it ("at least 3 characters") is not a key.

### How the shapes fit the surfaces

| Surface | A | B | C |
| --- | --- | --- | --- |
| Failures and field sentences the person reads | fits best: typed parameters, exhaustive catalogs | possible, parameters untyped | weak: sentences with values in them |
| Schema descriptions, OpenAPI | heavy: every description a case | possible, doubles every annotation | fits best: identifier keys, a document pass |
| Ontology labels | — | — | fits: one row per term and slot, or labels per language in the vocabulary itself |
| UI word tables (`defaultReviewWords`, `importWords`) | fits: the tables become the English catalog | fits | fits |
| CLI help | — | — | fits, through a `CliOutput.Formatter` that looks up descriptions |

## What this leaves for Benjamin to decide

1. **What a failure carries across the wire: words or a code.**
   - (a) A code with typed parameters (Shape A); the server's `reason: Sentence` fields and the form's English
     `message` annotations move into per-locale catalogs. Recommended: Effect's own wire type
     (`StandardSchemaV1FailureResult`) carries only finished words, and stored reasons (held rows, Activity, the
     left-out download) outlive the request, so only a code can be said later in the reader's language.
   - (b) Words, chosen by the server in the request's locale; the contract stays as it is.
   - (c) Both: a code plus an English sentence as fallback for old clients.

2. **How schema descriptions and OpenAPI text are localized.**
   - (a) English stays in the annotation; a command extracts it keyed by `$I` identifier and slot (Shape C).
     Recommended: it touches no schema, the identifier already exists on every `$I`-annotated schema, and Effect's
     JSON Schema writer copies only string titles and descriptions, so a typed key buys little there.
   - (b) Typed message keys in an augmented annotation (Shape B).
   - (c) Leave developer-facing text (OpenAPI, descriptions) in English and localize only what a person reads.

3. **How the locale reaches code that words things.**
   - (a) `CurrentLocale` as a `Context.Service`, provided by an HttpApi middleware from the member's saved choice,
     then Accept-Language; on the page, an atom. Recommended: a handler that words something without a locale fails
     to compile, which a `Reference` cannot give.
   - (b) A `Context.Reference` defaulting to English: no change to any `R`, but a missing provision says English
     silently.

4. **Which order between a schema's own `message` annotation and the locale's catalog.**
   - (a) The catalog wins and `message` annotations are retired, with a law refusing new ones. Recommended: a custom
     hook skips them anyway at this Effect commit, so keeping both invites words that never show.
   - (b) An annotation wins where present (the app's hook reads it first), as `SCHEMA.md` describes.

5. **Whether the ontology holds every language's label in the vocabulary module, revisiting decision 11.**
   - (a) Yes: each term's `prefLabel`, `altLabels` and `definition` become a map from language tag to text, and the
     projector writes one `skos:prefLabel` per tag, as the FOLIO explorer shows. Recommended: the text node already
     carries any lower-case tag (`packages/ontology/src/Graph.schema.ts:79-90`), so only `Described` and the constant
     in `Project.rules.ts` change.
   - (b) English stays in the vocabulary; other languages come from the extracted catalog (Shape C) at projection.
   - (c) English only for now.

6. **Whether to report the three stale passages of `SCHEMA.md` upstream** (hook precedence, function messages,
   `meta._tag`).
   - (a) Yes, as an issue on Effect with the probe's output. Recommended: the i18next example there is the one
     readers copy, and it silently does not work as written.
   - (b) No; note it in this packet only.
