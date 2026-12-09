import { assert, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { RequoteScalarInput, requoteScalarText } from "../../src/internal/requote.ts"
import { renderSingleQuoted } from "../../src/internal/stringifier.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
// literal-case: YAML source text the generator writes, read by the parser as written
const printable = S.Literals(["a", " ", "'", '"', "\\", "é", "#", ":", "[", "]", "😀"]).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map(A.join(""))
)

it.effect.prop(
  "escaping requote preserves the parsed value and is idempotent",
  [printable],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
    const text = renderSingleQuoted(value)
    const converted = O.getOrThrow(
      requoteScalarText(
        text,
        RequoteScalarInput.make({ value, style: "single-quoted", offset: 0, length: text.length }),
        '"',
        "Escaping"
      )
    )
    assert.isDefined(converted)
    if (P.isUndefined(converted)) return
    const parsed = yield* Yaml.parse(converted)
    const parsed1 = yield* Yaml.parse(text)
    assert.deepStrictEqual(parsed, parsed1)
    assert.strictEqual(parsed, value)
    assert.isTrue(
      O.match(
        requoteScalarText(
          converted,
          RequoteScalarInput.make({ value, style: "double-quoted", offset: 0, length: converted.length }),
          '"',
          "Escaping"
        ),
        { onNone: () => true, onSome: (again) => again === converted }
      )
    )
    const restored = O.getOrThrow(
      requoteScalarText(
        converted,
        RequoteScalarInput.make({ value, style: "double-quoted", offset: 0, length: converted.length }),
        "'",
        "Escaping"
      )
    )
    assert.strictEqual(restored, text)
    const stringify5 = yield* Yaml.stringify(parsed)
    const parsed2 = yield* Yaml.parse(stringify5)
    assert.deepStrictEqual(parsed2, parsed)
  }),
  runs
)

it.effect.prop(
  "conservative quoting is byte-idempotent and preserves plain scalar values",
  // literal-case: YAML source text the generator writes, read by the parser as written
  [S.Literals(["a", "b", "c"]).pipe(S.Array, Arbitrary.schema)],
  Effect.fnUntraced(function* ([chars]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
    const value = `word${A.join(chars, "")}`
    const converted = O.getOrThrow(
      requoteScalarText(
        value,
        RequoteScalarInput.make({ value, style: "plain", offset: 0, length: value.length }),
        "'",
        "Conservative"
      )
    )
    assert.isDefined(converted)
    if (P.isUndefined(converted)) return
    assertSome(
      requoteScalarText(
        converted,
        RequoteScalarInput.make({ value, style: "single-quoted", offset: 0, length: converted.length }),
        "'",
        "Conservative"
      ),
      converted
    )
    const parsed = yield* Yaml.parse(converted)
    const parsed3 = yield* Yaml.parse(value)
    assert.deepStrictEqual(parsed, parsed3)
    const stringify6 = yield* Yaml.stringify(parsed)
    const parsed4 = yield* Yaml.parse(stringify6)
    assert.deepStrictEqual(parsed4, parsed)
  }),
  runs
)

it.effect.prop(
  "escaping honours the README guarantee for plain, block, tagged, anchored and multiline scalars",
  [printable],
  ([value]) =>
    Effect.sync(() => {
      const quoted = renderSingleQuoted(value)
      const inputs: ReadonlyArray<readonly [string, RequoteScalarInput]> = [
        [
          quoted,
          RequoteScalarInput.make({
            value,
            style: "single-quoted",
            tag: "tag:yaml.org,2002:str",
            offset: 0,
            length: quoted.length
          })
        ],
        [
          quoted,
          RequoteScalarInput.make({ value, style: "single-quoted", anchor: "keep", offset: 0, length: quoted.length })
        ],
        [value, RequoteScalarInput.make({ value, style: "plain", offset: 0, length: value.length })],
        [value, RequoteScalarInput.make({ value, style: "block-literal", offset: 0, length: value.length })],
        [
          `'${value}\nnext'`,
          RequoteScalarInput.make({ value, style: "single-quoted", offset: 0, length: quoted.length + 5 })
        ]
      ]
      for (const [text, scalar] of inputs) {
        assertNone(requoteScalarText(text, scalar, '"', "Escaping"))
      }
    }),
  runs
)
