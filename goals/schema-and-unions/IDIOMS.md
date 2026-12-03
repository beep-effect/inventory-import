---
type: Reference
title: "Schema and unions, the idiom sheet"
description: The names Effect 4.1.7 and @beep/schema give for a transformation in a schema and for a tagged union, each with an example that compiled here, the traps and the house files to copy.
about: explorations/ideal-architecture
---

# Schema and union idioms: Effect 4.1.7, checked against this repository

Names read from `effect/src/{Schema,SchemaGetter,SchemaTransformation,SchemaIssue,Data}.ts` (4.1.7) and `@beep/schema`'s
`LiteralKit.schema.ts`. Every block type-checked with `tsrs` under `tsconfig.base.json` (language service on, all
diagnostics errors) and ran with bun; `//` arrows are printed output. Copy the house exemplars (section 6), not this.

## 1. Normalisation and transformation: `S.decodeTo(to, transformation)`

`S.decodeTo(to)` (no second argument) composes two schemas when `from.Type` is assignable to `to.Encoded`.
`S.decodeTo(to, t)` takes either a `SchemaTransformation.Transformation` or a plain `{ decode, encode }` pair of
`SchemaGetter.Getter`s. `S.decode(t)` is the same with `to = toType(self)` (a T-to-T clean-up).

- **SchemaTransformation** (pairs, invariant `Transformation<T, E, RD, RE>`): `transform({ decode, encode })` (pure,
  total), `transformOptional({ decode, encode })` (over `Option`), `transformEffect({ decode, encode })` (each returns
  `Effect<_, SchemaIssue.Issue, R>`: this is 4.1.7's transformOrFail), `makeTransformation({ decode, encode })` and
  `new Transformation(decode, encode)` (from getters), `passthrough`, `passthroughSupertype`, `passthroughSubtype`,
  ready-mades `trim`, `toLowerCase`, `toUpperCase`, `capitalize`, `uncapitalize`, `snakeToCamel`, `splitKeyValue`,
  `numberFromString`, `dateFromString`, `bigDecimalFromString`, `optionFromNullOr`, `optionFromOptionalKey`, ... .
  **Not in 4.1.7**: `transformOrFail`, `SchemaTransformation.split`, `SchemaTransformation.compose`.
- **SchemaGetter** (one direction, `Getter<T, E, R>`): `transform(f)`, `transformEffect(f)`, `transformOptional(f)`,
  `transformOptionalEffect(f)`, `checkEffect(f)` (T to T, returns a `FilterOutput`), `fail(f)` (f returns an Issue),
  `forbidden(message)` and the constant `forbiddenEncoding`, `passthrough()`, `succeed(t)`, `required()`, `omit()`,
  `withDefault(effect)`, `split({ separator })`, `splitKeyValue({...})` / `joinKeyValue`, `parseJson()` /
  `stringifyJson()`, coercers `String()`, `Number()`, `Boolean()`, `BigInt()`, `Date()`, and `trim`, `toLowerCase`,
  `toUpperCase`, `capitalize`, `uncapitalize`, `snakeToCamel`, `camelToSnake`, base64/hex/URI codecs.

```ts
// 1a. A two-way normalisation: a ready-made Transformation, then a getter pair.
const Sku = S.String.pipe(
  S.decodeTo(S.Trimmed, SchemaTransformation.trim()),
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() })
)
// "  bolt-m8 " -> BOLT-M8

// 1c. A getter that can fail: Effect<T, SchemaIssue.Issue>; our words are the issue's `message`.
const wholeCount = SchemaGetter.transformEffect<number, string>((text) =>
  /^\d{1,12}$/.test(text)
    ? Effect.succeed(globalThis.Number(text))
    : Effect.fail(new SchemaIssue.InvalidValue({ message: `"${text}" is not a whole count` }, text))
)
const Count = S.Trim.pipe(S.decodeTo(S.Int, { decode: wholeCount, encode: SchemaGetter.String() }))
// " 120 " -> 120 ; "12.5" -> FAIL "12.5" is not a whole count

// 1d. A lossy (one-way) normalisation states its encode side as forbidden.
const Initial = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((name: string) => Str.takeLeft(Str.trim(name), 1)),
    encode: SchemaGetter.forbidden(() => "an initial cannot be written back as a name")
  })
)

// 1e. checkEffect: a getter that only checks (T to T) and returns a FilterOutput.
const NotTodo = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.checkEffect((s: string) => Effect.succeed(s === "TODO" ? "a placeholder, not a value" : true)),
    encode: SchemaGetter.passthrough()
  })
)

// 1f. A missing key gets a value on decode; false is left out again on encode.
const OutFlag = S.Boolean.pipe(
  S.optionalKey,
  S.decodeTo(S.Boolean, {
    decode: SchemaGetter.withDefault(Effect.succeed(false)),
    encode: SchemaGetter.transformOptional(O.filter((b: boolean) => b))
  })
)

// 1g. split / splitKeyValue / parseJson are getters.
const Tags = S.String.pipe(
  S.decodeTo(S.Array(S.String), {
    decode: SchemaGetter.split({ separator: "|" }),
    encode: SchemaGetter.transform(A.join("|"))
  })
)
const Pairs = S.String.pipe(
  S.decodeTo(S.Record(S.String, S.String), {
    decode: SchemaGetter.splitKeyValue({ separator: ";", keyValueSeparator: "=", trim: true }),
    encode: SchemaGetter.joinKeyValue({ separator: ";", keyValueSeparator: "=" })
  })
)

// 1h. A Transformation from a getter pair: the class, or makeTransformation.
const lower = new SchemaTransformation.Transformation(
  SchemaGetter.toLowerCase<string>(),
  SchemaGetter.passthrough<string>()
)
const capital = SchemaTransformation.makeTransformation({
  decode: SchemaGetter.capitalize<string>(),
  encode: SchemaGetter.passthrough<string>()
})
const Word = S.String.pipe(S.decodeTo(S.String, lower), S.decodeTo(S.String, capital))

// 1i. SchemaGetter.fail: a getter that always fails, here with our words.
const Retired = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.fail(() => new SchemaIssue.InvalidValue({ message: "this column is no longer read" })),
    encode: SchemaGetter.passthrough()
  })
)
```

When: a getter pair for a one-off or one-way step; a `SchemaTransformation` when reused or ready-made. Our words:
`new SchemaIssue.InvalidValue({ message | expected }, input?)`. A lossy step's encode is `SchemaGetter.forbidden(...)`
or `forbiddenEncoding`; `passthrough()` only when re-encoding truly reproduces an input. Typed JSON: `S.fromJsonString`.

## 2. Checks, refinements, brands

```ts
// 2a. Built-in checks; `expected` is the noun phrase the default formatter prints, `message` replaces the whole line.
const Code = S.String.check(
  S.isMinLength(3),
  S.isPattern(/^[A-Z0-9-]+$/, { expected: "capitals, digits and hyphens" })
)
const Quantity = S.Int.check(S.isBetween({ minimum: 0, maximum: 1_000_000 }, { message: "a count from 0 to 1,000,000" }))

// 2b. makeFilter: a predicate of our own; return true/undefined, false, a string (our words) or { path, issue }.
const Even = S.Int.check(S.makeFilter((n: number) => n % 2 === 0 || `${n} is odd`, { expected: "an even number" }))

// 2c. A cross-field check sits on the struct and points at the field it blames.
class Range extends S.Opaque<Range, { readonly brand: unique symbol }>()(
  S.Struct({ from: S.Int, to: S.Int }).check(
    S.makeFilter((r) => (r.from <= r.to ? undefined : { path: ["to"], issue: `ends at ${r.to}, before ${r.from}` }))
  )
) {}

// 2d. refine narrows the type with a guard; brand names a nominal type.
const Upper = S.String.pipe(S.refine((s): s is Uppercase<string> => s === Str.toUpperCase(s), { expected: "capitals" }))
const ItemCode = Code.pipe(S.brand("ItemCode"))
// "abc" -> Expected capitals, digits and hyphens ; 3 -> 3 is odd ; { from: 5, to: 2 } -> ends at 2, before 5 at ["to"]
```

Names in 4.1.7: `makeFilter(filter, annotations?, abort?)` (also `makeFilterGroup`), `S.check(...)` / `.check(...)`,
`S.refine(guard, annotations?)`, `S.brand(id)`; checks `isPattern`, `isMinLength`, `isMaxLength`, `isLengthBetween`,
`isNonEmpty`, `isTrimmed`, `isLowercased`, `isUppercased`, `isBetween({ minimum, maximum })`, `isGreaterThan(OrEqualTo)`,
`isLessThan(OrEqualTo)`, `isInt`, `isFinite`, `isUUID`. There is no `S.filter`. Where words go: the filter's
annotations `{ expected }` (formatted as "Expected ...") or `{ message }` (verbatim; the formatter tries `message`,
then `expected`); a string returned from `makeFilter` overrides both. Decoding stops at the first failing check unless
`{ errors: "all" }` is passed.

## 3. Text into values: the idiomatic schema

When: one chain per reading: `Trim`, a pattern check with `expected` words, the shipped codec (`FiniteFromString`,
`BigDecimalFromString`, `DateTimeUtcFromString`) or `Literals.transform`, then the domain check.

```ts
// 3a. Money as whole cents, read from the digits ("1.005" is refused here, never rounded).
const MoneyText = S.Trim.pipe(
  S.decodeTo(S.String.check(S.isPattern(/^\d{1,10}(?:\.\d{1,2})?$/, { expected: "dollars with up to 2 decimals" })))
)
const Cents = MoneyText.pipe(
  S.decodeTo(S.Int.check(S.isGreaterThanOrEqualTo(0)), {
    decode: SchemaGetter.transform((text: string) => {
      const [whole = "0", fraction = ""] = Str.split(text, ".")
      return globalThis.Number(whole) * 100 + globalThis.Number(pipe(fraction, Str.padEnd(2, "0")))
    }),
    encode: SchemaGetter.transform((cents: number) => `${Math.trunc(cents / 100)}.${pipe(`${cents % 100}`, Str.padStart(2, "0"))}`)
  })
)
// " 12.3 " -> 1230 ; "1.005" -> FAIL ; encode 1205 -> "12.05" ; "03/04/2026" -> 2026-03-04 ; " PCS " -> each

// 3b. An integer count from plain digits: a pattern, then the shipped string-to-number codec, then the domain check.
const CountText = S.Trim.pipe(S.decodeTo(S.String.check(S.isPattern(/^\d{1,12}$/, { expected: "a whole count" }))))
const Count = CountText.pipe(S.decodeTo(S.FiniteFromString), S.decodeTo(S.Int.check(S.isGreaterThanOrEqualTo(0))))

// 3c. A date in a named format (MM/DD/YYYY) to the ISO day, two-way.
const UsDate = S.Trim.pipe(
  S.decodeTo(S.String.check(S.isPattern(/^\d{2}\/\d{2}\/\d{4}$/, { expected: "a date written MM/DD/YYYY" })))
)
const IsoDay = S.String.check(S.isPattern(/^\d{4}-\d{2}-\d{2}$/, { expected: "a day written YYYY-MM-DD" }))
const DayFromUs = UsDate.pipe(
  S.decodeTo(
    IsoDay,
    SchemaTransformation.transform({
      decode: Str.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$1-$2"),
      encode: Str.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$2/$3/$1")
    })
  )
)

// 3d. A boolean from several spellings: trim, lower-case, then each listed word mapped to its meaning.
const YesNo = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    S.Literals(["true", "yes", "y", "1", "false", "no", "n", "0"]).transform([
      true, true, true, true, false, false, false, false
    ])
  )
)
// " Yes " -> true ; encode false -> "false" (the first word for false) ; "maybe" -> Expected "true" | "yes" | ...

// 3e. A LiteralKit member from several spellings: the kit itself, or an alias Literals.transform maps onto it.
const Uom = LiteralKit(["each", "box", "kg"])
const UomAlias = S.Literals(["ea", "pcs", "bx", "kgs"]).transform(["each", "each", "box", "kg"])
const UomText = S.Trim.pipe(S.decode(SchemaTransformation.toLowerCase()), S.decodeTo(S.Union([Uom, UomAlias])))
```

House exemplars (and the hand-written code a lane would replace):

| Reading | Exemplar | Hand-written today |
| --- | --- | --- |
| money | `packages/catalog/contract/src/Item/values/UnitCost.value.ts:51` (decimal from digits via `S.BigDecimalFromString`; the repo stores costs as `BigDecimal`, not cents: no whole-cents schema exists) | `catalog/domain/src/Review/CellReading.rules.ts:74` `readUnitCost` |
| integer count | `packages/tooling/tool/cli/src/commands/Pr/Session.task.ts:260` (`S.FiniteFromString.pipe(S.decodeTo(S.Int))`) | `CellReading.rules.ts:90` `readCount` |
| named date format | none; the target check is `packages/catalog/contract/src/Item/values/IsoDate.value.ts:25` | `CellReading.rules.ts:102` `readDate` |
| boolean spellings | `packages/foundation/modeling/xlsx/src/internal/sheet.ts:120` `XmlBoolean` | `CellReading.rules.ts:118` `booleanWord` |
| LiteralKit spellings | none; nearest is `packages/access/domain/src/Session/values/SignUpSetting.value.ts:25` (lower-cased words) | `CellReading.rules.ts:110` `categoryKey` |

## 4. Tagged unions, three ways

```ts
// 4a. S.TaggedUnion: canonical `_tag` cases from field records.
const Shape = S.TaggedUnion({
  Circle: { radius: S.Finite },
  Square: { side: S.Finite }
})
const area = Shape.match({ Circle: ({ radius }) => 3 * radius ** 2, Square: ({ side }) => side ** 2 }) // data-last
const circle = Shape.cases.Circle.make({ radius: 2 }) // cases.X is the TaggedStruct
const isRound = Shape.guards.Circle(circle) // guards.X: (u: unknown) => u is X
const roundOnly = Shape.isAnyOf(["Circle"]) // (value: Shape) => value is Circle
const label = Shape.matchOrElse(circle, { Circle: () => "round" }, () => "other") // data-first, partial + orElse

// 4b. The house form (SF-6): a LiteralKit names the cases, each member is a schema, toTaggedUnion closes it.
const HoldKind = LiteralKit(["refused", "elsewhere"])
class Refused extends S.Opaque<Refused, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("refused"), reason: S.String })
) {}
class Elsewhere extends S.Opaque<Elsewhere, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("elsewhere"), tab: S.Int })
) {}
const Hold = HoldKind.mapMembers(() => Tuple.make(Refused, Elsewhere)).pipe(S.toTaggedUnion("kind"))
const holdText = Hold.match({ refused: ({ reason }) => reason, elsewhere: ({ tab }) => `in tab ${tab}` })
const order = Hold.discriminants // readonly ["refused", "elsewhere"]: toTaggedUnion only, not S.TaggedUnion

// 4b'. LiteralKit's own shortcut: kit.toTaggedUnion(tag)(fields per literal) builds plain S.Struct members.
const Patch = LiteralKit(["keep", "drop"]).toTaggedUnion("kind")({ keep: {}, drop: { reason: S.String } })
const patchText = Patch.match({ keep: () => "kept", drop: ({ reason }) => reason })

// 4c. Data.TaggedEnum: in-memory only, no schema, no decode.
type Opened = Data.TaggedEnum<{ Closed: {}; Detail: { readonly row: number } }>
const Opened = Data.taggedEnum<Opened>()
const opened = Opened.Detail({ row: 3 })
const openedText = Opened.$match(opened, { Closed: () => "closed", Detail: ({ row }) => `row ${row}` })
const isDetail = Opened.$is("Detail")(opened)

// 4c'. Generic over a type parameter: the one thing a schema union cannot say.
type Loaded<A> = Data.TaggedEnum<{ Waiting: {}; Done: { readonly value: A } }>
interface LoadedDef extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Loaded<this["A"]>
}
const Loaded = Data.taggedEnum<LoadedDef>()

// 4d. TaggedError family: Effect.catchTag(s) matches the error channel; a schema union of errors is for the wire.
class NotFound extends S.TaggedError<NotFound, { readonly brand: unique symbol }>()("NotFound", { key: S.String }) {}
class Refusal extends S.TaggedError<Refusal, { readonly brand: unique symbol }>()("Refusal", { reason: S.String }) {}
const Failure = S.Union([NotFound, Refusal]).pipe(S.toTaggedUnion("_tag"))
const lookup = (key: string): Effect.Effect<number, NotFound | Refusal> =>
  key === "" ? Effect.fail(Refusal.make({ reason: "empty" })) : Effect.fail(NotFound.make({ key }))
const recovered = lookup("x").pipe(
  Effect.catchTags({ NotFound: (e) => Effect.succeed(`no ${e.key}`), Refusal: (e) => Effect.succeed(e.reason) })
)
const failureText = Failure.match(NotFound.make({ key: "k" }), { NotFound: (e) => e.key, Refusal: (e) => e.reason })

// 4e. S.TaggedClass: a `_tag` class, usable as a union member.
class Point extends S.TaggedClass<Point, { readonly brand: unique symbol }>()("Point", { x: S.Finite }) {}
```

What each returns (4.1.7):
- `S.TaggedUnion(record)`: a `Union` schema plus `tag: "_tag"`, `cases` (each a `TaggedStruct`), `guards`,
  `isAnyOf(keys)`, `match`, `matchOrElse`. No `discriminants`. Members are field records only, so `S.Opaque`,
  `S.TaggedClass` or `S.TaggedError` members need `S.Union([...]).pipe(S.toTaggedUnion("_tag"))`.
- `S.Union([...]).pipe(S.toTaggedUnion(tag))`: the same union object plus `tag`, `discriminants` (tuple in member
  order), `cases`, `guards`, `isAnyOf`, `match`, `matchOrElse`. Any key, any member schema with a literal at `tag`;
  nested unions are flattened; a duplicate discriminant throws at module load.
- Both: `match(value, handlers)` / `match(handlers)(value)`, `matchOrElse(value, partial, orElse)` /
  `matchOrElse(partial, orElse)(value)`, results `Unify`d.
- `LiteralKit(literals)` (`@beep/schema/LiteralKit`): `S.Literals` (`literals`, `members`, `mapMembers`, `transform`)
  plus `Enum` (`Kit.Enum.a === "a"`), `is` (`Kit.is.a(u)`), `match`, `matchOrElse` (data-first and data-last, over the
  literal), `pick`/`omit` (sub-kits), `toTaggedUnion(tag)(fields)`. **Not in it**: `$match`, `$is`, `pickOptions`, `guards`.
- `Data.taggedEnum<T>()`: one constructor per tag (`Opened.Detail({ row })`, plain objects), `$is(tag)` (checks only
  `_tag`) and `$match` (data-first and data-last). `Data.TaggedEnum.WithGenerics<N>` plus an interface whose
  `taggedEnum` uses `this["A"]` gives generic constructors and `GenericMatchers`.
- Errors: `Effect.catchTag("NotFound", f)` / `Effect.catchTags({ ... })` (partial is allowed; unhandled tags stay in
  the error type) branch the error channel. A `toTaggedUnion("_tag")` over TaggedErrors is for decoding errors that
  crossed the wire and for an exhaustive `.match` over a value already in hand.

**Decision rule.** A schema union (house form 4b) whenever the set of cases is decoded, encoded, stored, sent,
logged as JSON, generated as an arbitrary or documented as JSON Schema, or simply named in a contract: that is every
case SF-6 covers. Use `S.TaggedUnion` only for a canonical `_tag` union whose members need no class of their own.
`Data.TaggedEnum` only for state that never leaves memory and is generic over a type parameter (4c'), which a schema
cannot express. SF-6 itself says every finite set of cases is a tagged union of schemas and names no exception, so a
non-generic `Data.TaggedEnum` (`packages/review/src/ReviewDraft.rules.ts:782`, `:912`,
`packages/review/src/internal/ReviewGrid.atoms.ts:65`) is a conflict with SF-6 as written; even the generic case is an
exception Benjamin has not recorded. Ask before keeping one.

## 5. Exhaustiveness: what a new case does

Checked by adding a third case and leaving each match at two (and by a handler for a case that does not exist):
| Form | Missing handler | Stale extra handler (case removed) |
| --- | --- | --- |
| `S.TaggedUnion(...).match` | TS2741 "Property 'Triangle' is missing" | accepted silently |
| `toTaggedUnion(...).match` (Tuple.make members) | TS2741 "Property 'moved' is missing" | accepted silently |
| `toTaggedUnion` over `mapMembers(() => [A, B])` (array literal) | **no error**: members widen, `discriminants` is `readonly []` | not tried |
| `LiteralKit.match` | TS2345 "Property 'moved' is missing" | TS2322 (NoExcessCases) |
| `LiteralKit.matchOrElse` / `X.matchOrElse` | none (orElse takes the rest) | LiteralKit: error; schema union: error (`never`) |
| `Data.taggedEnum().$match` | TS2741 "Property 'Gone' is missing" | accepted silently |
| `Match.type<U>().pipe(..., Match.exhaustive)` | TS2345 on `Match.exhaustive` (remaining `Moved`) | error on the stale arm |
| `Effect.catchTags` | none by design (partial recovery) | error |

`effect/Match` still fits for predicates beyond the tag (`Match.when`), a plain encoded value
(`Match.discriminatorsExhaustive("kind")` over `SignUpRule.Encoded`, `SignUpSetting.value.ts:37`), or a type with no
schema. `Match.tag` reads `_tag` only; `kind` needs `Match.discriminator("kind")`. On a schema union use its `.match`.

## 6. House exemplars to copy

`toTaggedUnion` with the union's own `.match` / `.guards` / `.isAnyOf`:

1. `packages/catalog/web/src/LiveReview.atoms.ts:327` `RunRequest` (LiteralKit + Tuple.make); `.match` :477, `.guards` :497, `.isAnyOf` :557.
2. `packages/foundation/modeling/vocabulary/src/Pointer.ts:383` `NoTermRead` and :523 `MarkReading`; matched in `packages/ontology/src/Pointers.rules.ts:666`.
3. `packages/catalog/domain/src/Import/values/FieldColumns.value.ts:121` `FieldColumn`; `ColumnMatch.match` (defined `packages/review/src/ReviewRegion.schema.ts:173`) at :200.
4. `packages/review/src/ReviewRegion.schema.ts:780` `Patch` via `LiteralKit.toTaggedUnion`; `Patch.match` in `packages/catalog/domain/src/Review/ReviewFold.rules.ts:133`.
5. `packages/catalog/web/src/internal/storedWaiting.ts:90` `OlderHold` (`S.Union` of tagged structs); `OlderHold.match` :241.

`S.decodeTo` with getters or transformations:

1. `packages/access/domain/src/Session/values/SignUpSetting.value.ts:25` words to a tagged union; effectful encode with our `InvalidValue` words; `forbiddenEncoding` for the arbitrary (:75).
2. `packages/foundation/modeling/xlsx/src/internal/sheet.ts:120` `XmlBoolean`: `Trim`, `S.decode(toLowerCase())`, `Literals`, `transform`.
3. `packages/review/src/ReviewDecision.schema.ts:295` `withDefault` / `transformOptional` on optional keys.
4. `packages/infra/src/Stage.schema.ts:597` `AccessEmail` (`Trim` into a checked string via `toLowerCase()`) and :616 split into `NonEmptyArray`.
5. `packages/catalog/contract/src/Item/values/UnitCost.value.ts:51` digits to an exact decimal; one-way `forbiddenEncoding` in its arbitrary (:41).
6. `packages/foundation/modeling/schema/src/Wire.schema.ts:77` `emptyAsNone` (C22): `""` as `None`, any other text through the field's schema, written back as `""`. Import it from `@beep/schema/Wire` for a header, a setting or a stored column that has no `null`; `nullAsNone` where it has one.

## 7. Traps met while compiling

- `SchemaTransformation.transform` is invariant in `E`: an `encode` returning `"true" | "false"` narrows `E` and then
  fails against a wider `Literals` (TS2345). Use a getter pair, or `Literals.transform([...])` (3d).
- `SchemaGetter.passthrough()` inside `makeTransformation` / `new Transformation` infers `unknown`: write
  `passthrough<string>()`. Inside `S.decodeTo(to, { ... })` it infers from `to`.
- `SchemaGetter.parseJson()` decodes to `MutableJson`; a struct target does not type-check. Use `S.fromJsonString`.
- `new SchemaIssue.InvalidValue(annotations, input?, options?)`: annotations first, not an `Option` of the input.
- `mapMembers(() => [A, B])` compiles but loses the tuple: `.match` stops being exhaustive. Always `Tuple.make(A, B)`.
- `S.TaggedUnion` takes field records, never classes; `S.Opaque` members work under `toTaggedUnion` (`cases.x` is the class).
- Language-service diagnostics that fired: `preferTypedSchemaDecoder` (use `S.decodeEffect` when the input already
  has the Encoded type), `newSchemaClass` (`X.make`, not `new X` for TaggedError), `yieldInCallArgument`,
  `preferEffectArray` (`A.join`), `preferEffectString` (`Str.toUpperCase`), `globalJson`, `schemaStructWithTag`
  (`S.Struct({ _tag: S.Literal(...) })` must be `S.TaggedStruct`; a `kind: S.Literal` is not flagged but `S.tag` is the house form),
  `schemaClassMissingBrand` is why every class passes `{ readonly brand: unique symbol }`.
- The PostToolUse hook (`hook shapes`) runs on every written file, `.scratch` too: `schema-types:check` (an exported
  schema exports `type X` and `namespace X { Encoded }`), `opaque-structs:check` (a named struct is an `S.Opaque`
  class), `dual:check` (a two-argument function is `dual`). The examples here are unexported to stay short.
- `exactOptionalPropertyTypes` did not bite here; on hand-built optional keys use `S.OptionFromOptionalKey` (SF-4).
