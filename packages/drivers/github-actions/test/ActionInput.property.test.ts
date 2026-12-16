import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { ActionInput, inputVariable } from "@beep/github-actions/ActionInput"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const JsonList = S.String.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

const Json = S.fromJsonString(S.Json).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

const UpperCased = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

// literal-case: RUNNER_OS values, spelled as the runner writes them.
const RunnerOs = LiteralKit(["Linux", "Windows", "macOS"])

// Leading and trailing whitespace off, as the line and pair parsers strip it.
const stripSpaces = Str.replace(/^\s+|\s+$/gu, "")

const read: {
  (text: string): <A>(config: Config.Config<A>) => Effect.Effect<A, Config.ConfigError>
  <A>(config: Config.Config<A>, text: string): Effect.Effect<A, Config.ConfigError>
} = dual(2, <A>(config: Config.Config<A>, text: string): Effect.Effect<A, Config.ConfigError> =>
  Effect.provideService(config, ConfigProvider.ConfigProvider, ActionInput.provider({ value: text }))
)

describe("ActionInput parser and formatter properties", () => {
  it.effect.prop(
    "runner-variable derivation preserves spaces, dashes and case and is stable",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void, S.SchemaError> {
      const variable = inputVariable(name)
      const upper = yield* UpperCased.decodeEffect(pipe(name, Str.replaceAll(" ", "_")))
      assert.strictEqual(variable, `INPUT_${upper}`)
      assert.strictEqual(ActionInput.variable(name), variable)
      assert.strictEqual(inputVariable(Str.slice(6)(variable)), variable)
    }),
    runs
  )

  it.effect.prop(
    "JSON lists preserve each string through parse/stringify/parse",
    [Arbitrary.schema(S.String.pipe(S.Array))],
    Effect.fnUntraced(function* ([values]): Effect.fn.Return<void, unknown> {
      const argument = ActionInput.list("value")
      const value2 = yield* JsonList.encodeEffect(values)
      const parsed = yield* read(argument, value2)
      assert.deepStrictEqual(parsed, values)
      const argument1 = ActionInput.list("value")
      const value3 = yield* JsonList.encodeEffect(parsed)
      const reparsed = yield* read(argument1, value3)
      assert.deepStrictEqual(reparsed, parsed)
      const value1 = yield* JsonList.encodeEffect(reparsed)
      const value7 = yield* JsonList.encodeEffect(parsed)
      assert.strictEqual(value1, value7)
    }),
    runs
  )

  it.effect.prop(
    "schema input preserves JSON values through its JSON boundary",
    [Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown> {
      const argument2 = ActionInput.schema("value", S.Json)
      const value4 = yield* Json.encodeEffect(value)
      const parsed = yield* read(argument2, value4)
      assert.isTrue(S.toEquivalence(S.Json)(parsed, value))
      const argument3 = ActionInput.schema("value", S.Json)
      const value5 = yield* Json.encodeEffect(parsed)
      const reparsed = yield* read(argument3, value5)
      assert.isTrue(S.toEquivalence(S.Json)(reparsed, parsed))
    }),
    runs
  )

  it.effect.prop(
    "line trimming and removal of blanks is idempotent and faithful",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([raw]): Effect.fn.Return<void, Config.ConfigError> {
      const parsed = yield* read(ActionInput.lines("value"), `\n${raw}\nanchor\n`)
      const formatted = A.join(parsed, "\n")
      const reparsed = yield* read(ActionInput.lines("value"), formatted)
      assert.deepStrictEqual(reparsed, parsed)
      assert.strictEqual(A.join(reparsed, "\n"), formatted)
      assert.deepStrictEqual(
        parsed,
        pipe(`${raw}\nanchor`, Str.split("\n"), A.map(stripSpaces), A.filter(Str.isNonEmpty))
      )
    }),
    runs
  )

  it.effect.prop(
    "pairs preserve separators within values and canonicalize whitespace and comments",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([raw]): Effect.fn.Return<void, Config.ConfigError> {
      const value = pipe(raw, Str.replaceAll(/[\r\n#]/g, ""), stripSpaces)
      const parsed = yield* read(ActionInput.pairs("value", {}), ` # comment\n key = ${value}\nanchor=x`)
      assert.deepStrictEqual(parsed, { key: value, anchor: "x" })
      const formatted = pipe(
        R.toEntries(parsed),
        A.map(([key, item]) => `${key}=${item}`),
        A.join("\n")
      )
      const reparsed = yield* read(ActionInput.pairs("value", {}), formatted)
      assert.deepStrictEqual(reparsed, parsed)
      assert.strictEqual(
        pipe(
          R.toEntries(reparsed),
          A.map(([key, item]) => `${key}=${item}`),
          A.join("\n")
        ),
        formatted
      )
    }),
    runs
  )

  it.effect.prop(
    "boolean and integer parsers preserve canonical string fidelity",
    [Arbitrary.schema(S.Boolean), Arbitrary.schema(S.Int)],
    Effect.fnUntraced(function* ([boolean, integer]): Effect.fn.Return<void, Config.ConfigError> {
      const parsedBoolean = yield* read(ActionInput.boolean("value"), String(boolean))
      const parsedInteger = yield* read(ActionInput.integer("value"), String(integer))
      assert.strictEqual(parsedBoolean, boolean)
      assert.strictEqual(parsedInteger, integer)
      const read2 = yield* read(ActionInput.boolean("value"), String(parsedBoolean))
      assert.strictEqual(read2, parsedBoolean)
      const read3 = yield* read(ActionInput.integer("value"), String(parsedInteger))
      assert.strictEqual(read3, parsedInteger)
    }),
    runs
  )
})

it.effect.prop(
  "string and redacted accessors preserve nonempty input bytes",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, Config.ConfigError> {
    const nonempty = `anchor${value}`
    const parsed = yield* read(ActionInput.string("value"), nonempty)
    const secret = yield* read(ActionInput.redacted("value"), nonempty)
    assert.strictEqual(parsed, nonempty)
    assert.strictEqual(Redacted.value(secret), parsed)
    const read4 = yield* read(ActionInput.string("value"), parsed)
    assert.strictEqual(read4, parsed)
  }),
  runs
)

it.effect.prop(
  "literal parsing preserves canonical spelling and repeats faithfully",
  [Arbitrary.schema(RunnerOs)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, Config.ConfigError> {
    const config = ActionInput.literals("value", ["Linux", "Windows", "macOS"])
    const parsed = yield* read(config, value)
    assert.strictEqual(parsed, value)
    const read5 = yield* read(config, String(parsed))
    assert.strictEqual(read5, parsed)
  }),
  runs
)

it.effect.prop(
  "text lists canonicalize comments and bullets with stable formatting",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([raw]): Effect.fn.Return<void, unknown> {
    const item = `item=${pipe(raw, Str.replaceAll(/[\r\n,]/g, ""), stripSpaces)}`
    const parsed = yield* read(ActionInput.list("value"), `# comment\n- ${item}\n* anchor`)
    assert.deepStrictEqual(parsed, [item, "anchor"])
    const formatted = yield* JsonList.encodeEffect(parsed)
    const reparsed = yield* read(ActionInput.list("value"), formatted)
    assert.deepStrictEqual(reparsed, parsed)
    const value6 = yield* JsonList.encodeEffect(reparsed)
    assert.strictEqual(value6, formatted)
  }),
  runs
)
