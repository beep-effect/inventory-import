---
type: Standard
title: Schema first
description: Data is an Effect Schema that decodes into canonical Effect values, normalises, defaults and refuses emptiness at the boundary, models every finite variant as a tagged union whose members and tags are PascalCase, annotates keys as keys, generates only valid values, exports its types under its own name, every struct an S.Opaque class, and builds a value with its checks off only inside a schema's decode.
tags: [schema, effect, engineering]
status: draft
reach: offered to beep-effect
---

The schema is the truth about the data. What a value is, what it becomes when it crosses a boundary, what it starts
as, what it is when the input leaves it out, and which cases it can be, are all said once, in the schema, and the code
around it reads as intent. These rules apply to every new package and to code as it moves into one; the app's existing
code is measured against them, not yet rewritten.

Every name below was checked in effect 4.2.2's source (`node_modules/effect/src`), and every example compiled and ran
under the repository's full type-check profile. The sources these rules come from are beep-effect's
`standards/schema-first-development-prompt.md` and its `schema-first-development`, `effect-first-development`,
`crispen` and `jsdoc-annotation-specialist` skills, and Effect's `SCHEMA.md` and `ARBITRARY.md`.

In the examples, `S` is `effect/Schema` and `$I` comes from the package's `src/internal/identity.ts`
([Identity](identity.md)).


## SF-1. A key, an element or a member is annotated as a key

A struct field, a tuple element, the element of an array or record and a union member are described with
`S.annotateKey`. A plain schema ends with `.pipe($I.annotate("Name", { description }))`. A schema class with an identifier argument takes
`$I.id("Name")` and a plain record with a literal description. A block or a wire-side annotation takes
`$I.named("Name", { description })`. Put the key annotation first in a field's pipe: after
`S.OptionFromOptionalKey` or a decoding default it is dropped from the generated JSON Schema.

```ts
export class Supplier extends S.Opaque<Supplier, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "Name on the supplier's invoices" })),
    codes: S.Array(S.NonEmptyString.annotateKey({ description: "One supplier code" })).pipe(
      S.annotateKey({ description: "Codes the supplier uses" })
    )
  }).pipe($I.annotate("Supplier", { description: "A company items are bought from" }))
) {}
// S.resolveAnnotationsKey(Supplier.fields.name)?.description === "Name on the supplier's invoices"
```

`rg -n '^\s*\w+\??:\s.*\.annotate\(' <package>/src` finds none. `SCHEMA.md` documents key annotations for
struct keys and tuple elements ("Key Annotations", "Element Annotations", "Key-level Annotations"). For array, record
and union members the call is accepted, but 4.1.4's JSON Schema output does not show it (tried: a described array
element and union member produce bare `items` and `anyOf` entries), so there it is documentation for the reader of
the code. Tried as well: a field described before `S.OptionFromOptionalKey` keeps its description in
`S.toJsonSchemaDocument`, one described after it loses it.

Judged: the reviewer (`.claude/agents/reviewer.md`)

## SF-2. A boundary decodes into Effect's own values

At a boundary (a file, a payload, a row, a setting) a value is decoded into the Effect type that means it, with the
schema `effect/Schema` ships, never kept as the string or number it arrived as.

| The value is | Decode with |
| --- | --- |
| a time (ISO string, millis, `Date`, HTTP date) | `S.DateTimeUtcFromString`, `S.DateTimeUtcFromMillis`, `S.DateTimeUtcFromDate`, `S.DateTimeUtcFromHttpDate`, `S.DateTimeZonedFromString` |
| a duration | `S.DurationFromMillis`, `S.DurationFromNanos`, `S.DurationFromString`, `S.DurationFromIsoString` |
| a size in bytes | `S.ByteSizeFromNumber`, `S.ByteSizeFromBigInt`, `S.ByteSizeFromString` |
| a decimal amount | `S.BigDecimalFromString` |
| bytes in text | `S.Uint8ArrayFromBase64`, `S.Uint8ArrayFromBase64Url`, `S.Uint8ArrayFromHex`; text in text: `S.StringFromBase64`, `S.StringFromBase64Url`, `S.StringFromHex`, `S.StringFromUriComponent` |
| a secret | `S.Redacted`, `S.RedactedFromValue` (settings: `Config.Redacted`) |
| an email | the boundary’s named schema over `Email` from `@beep/schema/Email` |
| a URL, query parameters | `S.URLFromString`, `S.URL`, `S.UrlParams`, `S.URLSearchParams` |
| JSON | `S.fromJsonString(schema)`, `S.Json`, `S.JsonObject`, `S.JsonArray` |
| a version | `S.SemVerFromString`, `S.SemVerRangeFromString` |
| a map or set | `S.HashMap`, `S.HashSet` |
| HTTP headers, cookies, DNS records, a graph | `S.Headers`, `S.Cookie`, `S.Cookies`, `S.DnsRecord` and its members, `S.Graph` |

Two things asked for have no schema in 4.1.4: a JSON patch is computed by the `effect/JsonPatch` module over
`S.Json` values, and XML is read by `effect/encoding/Xml`. A file's text encoding has no schema either; a format
package names its encodings with a `LiteralKit`.

```ts
export const Received = S.Struct({
  at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the delivery arrived" })),
  wait: S.DurationFromMillis.pipe(S.annotateKey({ description: "How long it waited" })),
  size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "File size" }))
}).pipe($I.annotate("Received", { description: "When a file arrived, its wait and its size" }))
```

The sensitive-field check in `bun run beep laws schema-types` reads password, token, signing secret, API key,
private key and email fields, including tagged-error fields. It follows local schema aliases, checks and decoding
pipelines. A review checks the decoded type of an imported codec. The public local test-account password
is the recorded exception.

Measure the UTF-8 text that crosses the boundary, including JSON escaping and separators. Import
`* as Utf8` from `@beep/text/Utf8`. Compare `Utf8.size(text)` with an `effect/ByteSize` budget.
Use `Utf8.byteLength(text)` where an offset or wire API requires a number. If the operation needs the
encoded bytes themselves, encode once and read the buffer's byte length. Tests can count independently.
See the [measurement decision](../../explorations/ideal-architecture/decisions/2026-12-15-utf8-owner.md).

No field holding a time, duration, byte size or amount is `S.String`, `S.Int` or `S.Finite`
(`rg -n '(At|[dD]ate|Bytes|Ms)\??:\s*S\.(String|Int|Finite)' <package>/src` finds none).

Judged: the reviewer (`.claude/agents/reviewer.md`)

## SF-3. A value is normalised in its schema

Trimming, case, splitting and similar clean-ups are getters on the schema (`effect/SchemaGetter`: `trim`,
`toLowerCase`, `toUpperCase`, `capitalize`, `split`, `splitKeyValue`, `parseJson` and others) or transformations
(`effect/SchemaTransformation`: `trim`, `toLowerCase`, `transform`, `transformOptional`, `transformEffect`), composed
with `S.decodeTo`. `S.Trim` is the ready-made trimming string. Business code never calls `.trim()` on a decoded value.

```ts
export const Sku = S.String.pipe(
  S.decodeTo(S.Trimmed, SchemaTransformation.trim()),
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Sku", { description: "A stock code in uppercase" })
)
// "  bolt-m8 " decodes to "BOLT-M8"
```

`rg -n '\.(trim|toLowerCase|toUpperCase)\(' <package>/src` finds nothing outside schema definitions; the defaults
law refuses a new one outside a schema ([laws](../laws.md)).

Check: `bun run beep laws defaults`

## SF-4. Absence is `Option`, decoded in the schema

A field that may be missing is `Option` on the decoded side. Use the `S.OptionFrom*` schema that matches what the
input does: `S.OptionFromOptionalKey` (key left out), `S.OptionFromNullOr` (`null`), `S.OptionFromNullishOr` (`null`
or `undefined`). `S.OptionFromOptional`, `S.OptionFromUndefinedOr` and `S.OptionFromOptionalNullOr` also exist; they
admit an explicit `undefined`, which `exactOptionalPropertyTypes` and JSON never produce, so they are used only where
an encoded `undefined` is real. A struct of independent `S.optionalKey` fields standing for "one of these cases" is a
tagged union instead (SF-6).

No decoded type has an optional property: `rg -n 'S\.optionalKey\(|S\.optional\(' <package>/src` finds only
encoded-side keys wrapped by an `OptionFrom*` or a decoding default.

A React component's own optional props stay `?:`, with defaults in destructuring. In `.tsx`, strict
`=== undefined` and `!== undefined` comparisons on its props (including destructured names) may distinguish
omission from explicit null. The defaults law still counts `??`, null comparisons and non-prop absence checks.

Check: `bun run beep laws defaults`

## SF-5. Starting values and missing-input values live on the schema

Ask of every field what it starts as and what it is when the input leaves it out. When one value answers both, put it
on the field: `S.withConstructorDefault(...)` for `make`, `S.withDecodingDefaultTypeKey(...)` (or
`S.withDecodingDefaultKey`) for decoding. An array starts empty, a flag starts at its usual value, an `Option` starts
as `Effect.succeedNone`, a tag is `S.tag("Value")`. Never a default for an identity, an authority, provenance, money,
or a field whose empty value is the widest one. No `*Defaults` object, no `??` fallback in business code.

```ts
export class Line extends S.Opaque<Line, { readonly brand: unique symbol }>()(
  S.Struct({
    note: S.String.pipe(
      S.annotateKey({ description: "A remark, when the file has one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    tags: S.Array(S.String).pipe(
      S.annotateKey({ description: "Labels" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    active: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it is sold" }),
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true))
    )
  }).pipe($I.annotate("Line", { description: "One line" }))
) {}
// Line.make({}) has note None, tags [], active true; decoding {} gives active true
```

`rg -n ' \?\? |Defaults\b' <package>/src` finds nothing that a schema default could hold; the defaults law refuses
a new `??` ([laws](../laws.md)).

Check: `bun run beep laws defaults`

## SF-10. An emptiness rule on data is a schema check, made where the data comes in

My rule, 2026-11-29 (goals/idiom-rules, I1; numbered last so the rules after SF-5 keep their numbers). When code tests
a list or a text for emptiness because that data must not be empty (a payload, a stored row, a file's reading, a
config value), the schema where the data comes in says so and decodes it once. After that line the code trusts the
type and tests nothing again, as SF-3 to SF-5 ask for clean-ups, absence and defaults.

```ts
// a list that must hold one at least: decodes to readonly [string, ...Array<string>]
export const Recipients = S.NonEmptyArray(S.String).pipe($I.annotate("Recipients", { description: "One or more recipients" }))
// or, when the type stays ReadonlyArray<string>
export const Tags = S.Array(S.String).check(S.isNonEmpty()).pipe($I.annotate("Tags", { description: "One or more tags" }))
// a text that must hold something
export const Label = S.NonEmptyString.pipe($I.annotate("Label", { description: "A non-empty label" }))
export const Name = S.String.check(S.isNonEmpty()).pipe($I.annotate("Name", { description: "A non-empty name" }))
```

A test that branches on a result the code just computed (the rows an insert returned, the problems a review found)
is not a rule on data: it stays code, written with the predicates of [idioms.md](idioms.md), ID-1. A move into a
schema that would make a decode refuse what a screen used to handle, or that changes a model's lock file, is mine to
decide first.

No law can tell a rule on data from a branch on a result, so none holds this one. `bun run beep laws
empty-checks` (`empty-checks:check`) names every raw emptiness test, so each is read once against this rule; the
places that moved into a schema are listed in `goals/idiom-rules/PLAN.md`.

Judged: the reviewer (`.claude/agents/reviewer.md`)

## SF-6. Every finite set of cases is a tagged union

States, results, modes, kinds and any case that carries its own data are a tagged union, never one struct with
optional parts or a string flag beside the data it governs. Name the discriminator domain with `LiteralKit`, make
each member a schema (`S.Opaque` over an `S.Struct` with `S.tag(...)`, `S.TaggedStruct`, `S.TaggedClass`,
`S.TaggedError`), and close it with `Kind.mapMembers(() => Tuple.make(A, B)).pipe(S.toTaggedUnion("kind"))`
(`S.TaggedUnion` only for canonical `_tag` unions). Nest unions where the domain nests (a fatal diagnostic of kind
quoting, say). Branch with the union's own `.match`, `.cases`, `.guards` and `.isAnyOf`, so adding a case is a
compile error at every match.

Where a set of cases lives decides its form (Benjamin, 2026-11-30, "A union is a schema union unless it lives only in
memory"). Cases that carry data and are decoded, stored, sent, generated or named in a contract are a schema union: a
`LiteralKit` closed by `S.toTaggedUnion`, or `S.TaggedUnion` for plain `_tag` cases. Cases that carry data and are
made and read only in memory, such as a screen's state or an action's outcome, may be a `Data.TaggedEnum`, branched
with its own `$match` and `$is`. A flag that carries no data is a `LiteralKit` wherever it lives, across a boundary or
in memory, read with its `.match` or `.matchOrElse` (Benjamin, 2026-11-30, "A named literal domain is a LiteralKit");
an inline `S.Literals` in one field that nothing branches on may stay.

```ts
const DelimiterChoiceKind = LiteralKit(["Detect", "Fixed"])
class Detect extends S.Opaque<Detect, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Detect") }).pipe($I.annotate("Detect", { description: "Find the delimiter" }))
) {}
class Fixed extends S.Opaque<Fixed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Fixed"),
    delimiter: S.Literals([",", ";"]).pipe(S.annotateKey({ description: "The delimiter" }))
  }).pipe($I.annotate("Fixed", { description: "Use this delimiter" }))
) {}
export const DelimiterChoice = DelimiterChoiceKind.mapMembers(() => Tuple.make(Detect, Fixed)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("DelimiterChoice", { description: "How the delimiter is chosen" })
)
export const describeChoice = DelimiterChoice.match({
  Detect: () => "detected",
  Fixed: ({ delimiter }) => `fixed ${delimiter}`
})
```

[The switch law](no-switch.md) checks the syntax independently.

`unions:check` (goals/schema-and-unions, step 3) refuses, outside its
ledger, a discriminator (`kind`, `type`, `status`, `state`, `mode`,
`variant`, `step` or `outcome`) compared by hand with a word some schema declares, and an `S.Union` with a struct or
class member that no `S.toTaggedUnion` closes. A review finds no struct with two or more optional fields that are never
present together; no parser can.

Check: `bun run beep laws unions`

## SF-7. A schema generates only valid values

Checks are strict enough that `Arbitrary.schema(X)` (`effect/Arbitrary`) produces only values the domain accepts:
counts are `S.Int` with `S.isBetween` or `S.isGreaterThanOrEqualTo` (`S.Natural` is the non-negative integer),
strings and arrays carry `S.isMinLength`/`S.isMaxLength` where the domain bounds them, patterns use `S.isPattern`.
Where a check cannot steer generation, a declaration supplies `toCodecArbitrary` (the 4.1.4 name of what is
sometimes called a "toArbitrary" annotation), or the test passes `Arbitrary.schema(X, { shrink })`. Every new named
schema has the property "generates only valid values".

```ts
export const Count = S.Int.check(S.isBetween({ minimum: 0, maximum: 1_000_000 })).pipe(
  $I.annotate("Count", { description: "A whole number from 0 to 1,000,000" })
)

it.prop("Count generates only valid values", [Arbitrary.schema(Count)], ([n]) => {
  expect(S.is(Count)(n)).toBe(true)
})
```

SF-7 accepts both forms. My rule, 2026-11-29
([TestSchema named for new codec tests](../../explorations/effect-test-services/decisions/2026-11-29-testschema-named-for-new-codec-tests.md)):
a new codec test uses `effect/testing/TestSchema`, with `new TestSchema.Asserts(X)`.
`arbitrary().verifyGeneration()` is the property above, `verifyRoundTripEffect()` the round trip, and
`decoding()` and `encoding()` give `succeedEffect` and `failEffect`, each run inside `it.effect`. Only the Effect forms
and `verifyGeneration`: the other forms return promises. `promises:check` refuses one that is awaited or used in an
`async` function; one returned straight from `it()` (`it("x", () => asserts.verifyRoundTrip())`) passes it, and is
caught by review. A codec that is lossy on
purpose (it trims or lower-cases, say) gets `decoding` and `encoding` cases, never the round trip. The
existing "generates only valid values" tests stay as they are until each is touched for another reason.

```ts
export const Count = S.Int.check(
  S.isBetween({ minimum: 0, maximum: 1_000_000 }, { expected: "a count from 0 to 1,000,000" })
).pipe($I.annotate("Count", { description: "A whole number from 0 to 1,000,000" }))

const asserts = new TestSchema.Asserts(Count)

it("Count generates only valid values", () => {
  asserts.arbitrary().verifyGeneration()
})

it.effect("Count encodes and decodes back to itself", () => asserts.verifyRoundTripEffect())

it.effect("Count reads 12", () => asserts.decoding().succeedEffect(12))

it.effect("Count refuses -1 in our words", () =>
  asserts.decoding().failEffect(-1, "Expected a count from 0 to 1,000,000")
)
```

A refusal's exact words are asserted only where the words are this repository's own: an `expected` annotation, as
above, or a message we wrote
([exact refusal words only where ours](../../explorations/effect-test-services/decisions/2026-11-29-exact-refusal-words-only-where-ours.md)).
Elsewhere a refusal is checked as a failure, named per input; Effect's own wording is never asserted.

Each new schema file has a `*.property.test.ts` with that property, and `Arbitrary.schema` does not throw. A
new codec test imports `effect/testing/TestSchema`, uses none of its promise forms (`promises:check` for an awaited or
`async` one, review for one returned straight from `it()`), and asserts no refusal's words that Effect wrote.

Judged: the reviewer (`.claude/agents/reviewer.md`)

## SF-8. Call pure data operations on the owning schema

A named schema owns the operations a caller needs for its data. Put them on the class as `static readonly` members, or attach them to the final, distinct schema value with `withStatics`. Use the Effect factory's name for a codec, guard or assertion. For example, read `yield* Row.decodeUnknownEffect(input)` and pass `Row.is` directly to a filter. A schema's structural equivalence is `Row.equivalence = S.toEquivalence(Row)`. Use `equals` for an equality operation with those semantics. A union supplies its own matcher and case guards. A literal kit supports both `Status.is(value)` and `Status.is.Ready(value)`.

Use `Row.Collection.decodeUnknownEffect` for an ordinary array of rows. It preserves order and duplicates and accepts an empty sequence. Its JSON text view is `Row.Collection.FromJson`. A nonempty, unique or otherwise constrained collection gets a name that carries that distinction.

A named view owns the operations on that representation. `Row.FromJson.decodeEffect(text)` parses JSON and validates a row if its view is `S.fromJsonString(Row)`. A JSON codec over `S.Unknown` accepts any valid JSON. Preserve the input contract, parse options, error mapping and synchronous or asynchronous behavior of each caller. Application-specific recovery stays at the boundary. Use only the operations a caller needs. The choice of a throwing codec still requires a throwing boundary.

A tagged error can own a pure translation of a typed failure and explicit context. For an error used by many commands, `fs.remove(path).pipe(CommandFailed.mapRemoveError(path))` names the operation that produces the diagnostic. Use `mapError` when the error has one unambiguous translation. The caller still chooses when to recover, log, retry or run another effect. See the [error translation decision](../../explorations/ideal-architecture/decisions/2026-12-05-schema-owned-error-translations.md).

Use field-level constructor and decoding defaults according to SF-5. Give a distinct complete value a short name on the schema, such as `State.empty`. It can differ from what `State.make({})` produces. A factory or getter supplies a fresh value when callers mutate it. An intrinsic preset requires no request, service, clock or user context.

Attach statics to a schema the module owns. Decorating an imported singleton would change it for all importers. A reader that accepts its schema as a parameter still derives the requested operation from that parameter. A fold that chooses actions using several models or a service belongs with that workflow.

See the [worked pattern](schema-first-development-prompt.md#pattern-6-schema-owned-operations-and-values), the [ownership inventory](../../goals/schema-owned-operations/INVENTORY.md) and the [view and preset trait](../../.agents/traits/schema-owns-its-views-and-presets.md).

Check: `bun run beep laws schema-operations`

## SF-9. Which schema form, and its types under its own name

Plain data is `class X extends S.Opaque<X, { readonly brand: unique symbol }>()(S.Struct({...}).pipe($I.annotate("X", { description }))) {}`,
built with `X.make(...)`. A schema with instance members, an `.extend` chain or a stored entity is `S.Class` or
`S.TaggedClass`; an error is `S.TaggedError`. Every class and Opaque carries the brand.

Amended 2026-11-29 by my shape rules (goals/shape-rules, R4 to R6):

- **Every struct schema is an `S.Opaque` class** (R6). A named `const X = S.Struct({…})` or `S.TaggedStruct(…)`
  becomes the Opaque form above. The brand is a type, so what is decoded and encoded stays the same, but an object
  literal no longer type-checks as `X`: whatever builds one writes `X.make({…})`. A struct nested in another schema
  stays as it is unless code outside its schema names its type. An `S.Class` or `S.TaggedClass` stays one.
- **A schema that is not a class exports its types under its own name** (R4): its decoded type, and its encoded type
  written out.

  ```ts
  export const Sku = S.String.pipe(S.brand("Sku"), $I.annotate("Sku", { description: "A stock code" }))
  export type Sku = typeof Sku.Type
  export declare namespace Sku {
    export type Encoded = string
  }
  ```

  A tagged union with inline cases (`S.TaggedUnion({ … })`) also names each case in its namespace, and each case's
  encoded type in a namespace of the case, so every encoded type anywhere is `X.Encoded`. The case's type is the
  union's narrowed by its tag (`Extract`), so no `typeof` is written for it. Code writes `AnsweredBy.Model` and
  `AnsweredBy.Model.Encoded`, never `typeof AnsweredBy.cases.Model.Type`.

  ```ts
  export declare namespace AnsweredBy {
    export type Model = Extract<AnsweredBy, { readonly _tag: "Model" }>
    export namespace Model {
      export interface Encoded {
        readonly _tag: "Model"
        readonly provider: AiProvider.Encoded
        readonly model: string
        readonly fallback: boolean
      }
    }
    export type Rules = Extract<AnsweredBy, { readonly _tag: "Rules" }>
    export namespace Rules {
      export interface Encoded {
        readonly _tag: "Rules"
        readonly reason: string
      }
    }
    export type Encoded = Model.Encoded | Rules.Encoded
  }
  ```

  A union whose case is its own class (SF-6's `Detect` and `Fixed`) names that case by its class (`Fixed`,
  `Fixed.Encoded`); the union's namespace holds only its own `Encoded`.
- **Only an exported schema** follows R4 and R5. A schema its file does not export writes `type X = typeof X.Type`,
  unexported and with no namespace, when its type is named; if its `Encoded` is needed elsewhere, the schema is
  exported, since the drift test can only reach an exported schema.
- **A class or `S.Opaque` schema exports only its encoded type** (R5): the class already names the decoded type.

  ```ts
  export class Supplier extends S.Opaque<Supplier, { readonly brand: unique symbol }>()(
    S.Struct({ name: S.NonEmptyString }).pipe($I.annotate("Supplier", { description: "A company items are bought from" }))
  ) {}
  export declare namespace Supplier {
    export interface Encoded {
      readonly name: string
    }
  }
  ```

- **Code that uses a schema's type writes `Sku`, `Sku.Encoded` or `Supplier.Encoded`**, never `typeof Sku.Type` or
  `typeof Supplier.Encoded`. The one place `typeof X.Type` stays is R4's own `export type X` line, or a private schema's `type X`.
- **A written-out `Encoded` cannot drift.** Each package whose schemas write it out holds a generated
  `test/Encoded.types.test.ts` that compares each with the schema's own (`expectTypeOf<X.Encoded>().toEqualTypeOf<typeof X.Encoded>()`,
  the one other place `typeof X.Encoded` is written), so a field changed on one side fails the package's type-check.
  Git ignores it: the package's turbo task `encoded:write` (`beep-cli laws encoded --write --package .`) writes it
  before the package's type-check, tests and build, so it is never edited by hand and never committed
  (goals/merge-conflicts, step 3). The task is each package's own, so a change elsewhere leaves the package's tasks
  replayable (goals/ci-cache, step 7). A package configured by `config-sync` or `create-package` with no comparisons
  gets a skipped test at the same path (an empty module in a package with no test runner), so a cache hit also
  replaces obsolete comparisons; `bun run beep laws encoded --write` writes every package's by hand.

`rg -n 'S\.Opaque<\w+>\(\)|S\.Class<\w+>\(' <package>/src` finds none without the brand.
`opaque-structs:check` refuses a named struct schema.
`schema-types:check` refuses an exported schema without its `export type` line or a
written-out `Encoded`, an exported `S.Opaque`, `S.Class`, `S.TaggedClass` or `S.TaggedError` class without its
`Encoded` interface, and every `typeof X.Type` or `typeof X.Encoded` but those two places. A written-out `Encoded`
that drifts fails its package's type-check (`bun run check`), on the drift test written before it. A library's own blocks
(`Domain.Command`, `Model.Class`) are not read. Each listed law's ledger only falls (`docs/laws.md`).

Check: `bun run beep laws opaque-structs`, `bun run beep laws schema-types`

## SF-11. A typed value is decoded or proved

My rule, 2026-11-30 ([decision](../../explorations/ideal-architecture/decisions/2026-11-30-an-unchecked-value-is-decoded-or-proved.md)),
and where it holds, 2026-12-01
([decision](../../explorations/ideal-architecture/decisions/2026-12-01-an-unchecked-constructor-stays-only-inside-a-schemas-decode.md)).
A value typed as a schema's class is valid wherever it is held. Data not validated yet goes through the schema's
decode, and the caller handles the refusal; a value the code makes is built with `X.make({…})`, its checks on. The
unchecked constructor, `X.make({…}, { disableChecks: true })`, stays only inside a schema's decode: the `decode` of
`S.decodeTo` or `S.decode`, or of a `SchemaTransformation`, where the value was just decoded by the schema the
transformation starts from. A row read from storage is decoded that way too, its mapper a codec. This replaces the
sentence of R6 ([shape-rules](../../goals/shape-rules/SPEC.md)) that kept the unchecked constructor for data "not
validated yet". The encoded side is not such a value: `S.toEncoded(X).make({…}, { disableChecks: true })` builds a draft, such as a
form's opening, where a blank is meant not to be valid yet, and the draft is decoded through `X` on submit (2026-12-03,
[decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-encoded-side-is-not-a-place.md)).

```ts
// Refused: the value is typed as Item and may not be one.
const item = Item.make({ sku, quantity }, { disableChecks: true })

// Decoded: the refusal is the caller's to handle.
const item = yield* S.decodeEffect(Item)({ sku, quantity })

// Proved: the row was just decoded by a struct of Item's own fields, so Item's checks would run twice.
export const ItemFromRow = S.Struct(Item.fields).pipe(
  S.decodeTo(S.toType(Item), {
    decode: SchemaGetter.transform((row) => Item.make(row, { disableChecks: true })),
    encode: SchemaGetter.forbiddenEncoding
  }),
  $I.annotate("ItemFromRow", { description: "An inventory item decoded from its stored fields" })
)
```

Where a place moves from the unchecked constructor to a decode or a checked `make`, a value past a bound that flowed
on to a later check now meets its refusal where it is built. Each such place is listed with the check it reached
before, ahead of the change, in [reference-grade's plan](../../goals/reference-grade/PLAN.md); one that would change
what a person sees is mine to decide first.

`unchecked:check`, part of `bun run check`, reads every property named
`disableChecks` in every code file under `apps/` and `packages/` that is not a test, and refuses each one outside a
schema's decode or a `make` of `S.toEncoded(X)`, from the syntax tree. A test is not read: it builds a refused value on purpose. Its ledger
(`ledgers/unchecked.json`, in each package) holds the 214 places of 2026-12-01, and only falls. What it does not see
is in the header of `Laws/internal/uncheckedCode.ts`.

Check: `bun run beep laws unchecked`

## SF-12. A literal member and a tag are PascalCase

My rule, 2026-12-03 ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-literal-members-are-pascal-case-stored-values-too.md)).
Every string member of a literal union or a discriminated union of ours is PascalCase, as Effect names its own tags: a
`LiteralKit`, `S.Literals` or `S.Literal` member, an `S.tag`, `S.TaggedStruct`, `S.TaggedClass` or `S.TaggedError`
tag, a `Data.TaggedEnum` member, and a member of a plain TypeScript string-literal union. Never kebab-case, snake_case,
camelCase or lower case. The member then reads as a property (`ShownForm.Enum.SignIn`, `ShownForm.is.SignIn`,
`{ SignIn: () => … }`), never as a quoted key (`ShownForm.Enum["sign-in"]`). An acronym is cased as one word: `Csv`,
`Xlsx`, `Sku`, `HttpError`
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-an-acronym-in-a-member-is-one-word.md)).

The encoded value is the same word: what is stored in D1, inside stored JSON, sent on our API or put in a URL is
PascalCase too, and a change to a stored word is a migration that rewrites the rows. A word shown to a person comes
from a words map (`defaultReviewWords`, `importWords`), never from the member.

A value a third party defines or reads as written stays as it is: an HTTP method or header, a MIME type, a Better Auth
role, endpoint or field, an ISO or UN code (a currency, a unit), a CSS or DOM value, a value a person types on a
command line, an OpenTelemetry attribute, a provider's API value. So does a member that mirrors a name it must equal (a
property key or a column, as `Field`'s `sku` and `unitCost`; a file ending, as `KindEnding`'s `command`; an HttpApi
group or endpoint), a word people write by hand in our Markdown or `package.json` (`state: answered`, `beep.layer`),
and a word in a page's address (`?step=upload`)
([names](../../explorations/ideal-architecture/decisions/2026-12-03-a-member-that-mirrors-a-name-keeps-its-spelling.md),
[documents](../../explorations/ideal-architecture/decisions/2026-12-03-words-people-write-in-our-documents-are-kept.md),
[addresses](../../explorations/ideal-architecture/decisions/2026-12-03-words-in-an-address-are-kept.md)). The call
carries the mark `// literal-case: <why>` on the line directly above it, so the exception is said where it is made.

Where no migration reaches a stored word (a Durable Object's storage, the browser's storage), the decode also reads
the old word and gives the new one, so a value saved before the change still opens.

```ts
// Refused: the members are quoted wherever they are read.
export const ShownForm = LiteralKit(["sign-in", "sign-up"])
ShownForm.match(current, { "sign-in": () => ShownForm.Enum["sign-up"], "sign-up": () => ShownForm.Enum["sign-in"] })

// Kept.
export const ShownForm = LiteralKit(["SignIn", "SignUp"])
ShownForm.match(current, { SignIn: () => ShownForm.Enum.SignUp, SignUp: () => ShownForm.Enum.SignIn })

// Kept: the browser defines these words.
// literal-case: the DOM (HTMLInputElement.autocomplete)
const Autocomplete = LiteralKit(["email", "current-password", "new-password"])
```

`literal-case:check`, part of `bun run check`, reads the syntax tree of every code file under `apps/` and `packages/`,
tests included, and refuses a string member that is not PascalCase in a `LiteralKit`, `S.Literals`, `S.Literal` or
`S.tag` call, a `Tagged*` tag and a `Data.TaggedEnum` member, unless the call carries the mark
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-pascal-case-literals-is-a-law-and-a-trait.md)).
A plain TypeScript union, and whether a marked member really is a third party's, are the trait
[`literals-are-pascal-case`](../../.agents/traits/literals-are-pascal-case.md)'s to judge. What the law does not see is
in the header of `Laws/internal/literalCaseCode.ts`.

Check: `bun run beep laws literal-case`
