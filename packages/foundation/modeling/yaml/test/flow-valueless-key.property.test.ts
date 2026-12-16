import { assert, describe, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { parse } from "yaml"

import type { YamlParseError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(200) }

class Entry extends S.Opaque<Entry, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.Literals(["Plain", "Double", "Single", "Tagged", "Explicit"]),
    value: S.Literals(["None", "Empty", "Plain", "Quoted", "FlowSeq", "FlowMap"])
  })
) {}

// literal-case: YAML source text the generator writes, read by the parser as written
const Separator = S.Literals([", ", ",", " , ", ",\n  ", ", # note\n  "])

const Layout = S.Literals(["Root", "MapValue", "SeqItem", "FlowSeq", "NestedFlowMap"])

type Layout = typeof Layout.Type

const renderKey: {
  (entry: Entry, index: number): string
  (index: number): (entry: Entry) => string
} = dual(2, (entry: Entry, index: number): string => {
  const uniqueIndexedName = `k${index}`
  if (entry.key === "Double") return `"${uniqueIndexedName}"`
  if (entry.key === "Single") return `'${uniqueIndexedName}'`
  if (entry.key === "Tagged") return `!!str ${uniqueIndexedName}`
  return entry.key === "Explicit" ? `? ${uniqueIndexedName}` : uniqueIndexedName
})

const values: R.ReadonlyRecord<Entry["value"], string> = {
  None: "",
  Empty: ": ",
  Plain: ": v",
  Quoted: ': "v"',
  FlowSeq: ": [x, y]",
  FlowMap: ": {p, q}"
}

const renderMap: {
  (entries: ReadonlyArray<Entry>, separator: string, trailingComma: boolean): string
  (separator: string, trailingComma: boolean): (entries: ReadonlyArray<Entry>) => string
} = dual(
  3,
  (entries: ReadonlyArray<Entry>, separator: string, trailingComma: boolean): string =>
    `{${A.join(
      A.map(entries, (entry, index) => `${renderKey(entry, index)}${values[entry.value]}`),
      separator
    )}${trailingComma ? "," : ""}}`
)

const layouts: R.ReadonlyRecord<Layout, (map: string) => string> = {
  Root: (map) => `${map}\n`,
  MapValue: (map) => `k: ${map}\nz: 1\n`,
  SeqItem: (map) => `- ${map}\n- w\n`,
  FlowSeq: (map) => `[${map}, w]\n`,
  NestedFlowMap: (map) => `{outer: ${map}, z}\n`
}

describe("value-less flow mapping keys", () => {
  it.effect.prop(
    "flow mappings with value-less keys and empty values match the yaml oracle",
    [
      Arbitrary.schema(Layout),
      Arbitrary.schema(S.Array(Entry).check(S.isMinLength(1), S.isMaxLength(4))),
      Arbitrary.schema(Separator),
      Arbitrary.schema(S.Boolean)
    ],
    ([layout, entries, separator, trailingComma]) =>
      Effect.sync(() => {
        const input = layouts[layout](renderMap(entries, separator, trailingComma))
        assertSuccess(Yaml.parseResult(input), parse(input))
      }),
    runs
  )

  it.effect(
    "ends an implicit flow key at `,` or `}` with an empty value (YAML 1.2 ns-flow-map-implicit-entry)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, YamlParseError> {
      const keyBeforeComma = "{a, b}\n"
      const keyBeforeCommaValue = yield* Yaml.parse(keyBeforeComma)
      assert.deepStrictEqual(
        keyBeforeCommaValue,
        parse(keyBeforeComma),
        'a plain key with no value used to run on across the comma and swallow the entries after it ({"a b": null})'
      )
      const emptyValueBeforeComma = "{a: , b}\n"
      const emptyValueBeforeCommaValue = yield* Yaml.parse(emptyValueBeforeComma)
      assert.deepStrictEqual(
        emptyValueBeforeCommaValue,
        parse(emptyValueBeforeComma),
        'an empty value before a comma used to take the next key ({a: "b"}); the independent oracle is the yaml devDependency, so a shared-defect round-trip cannot go green'
      )
    })
  )
})
