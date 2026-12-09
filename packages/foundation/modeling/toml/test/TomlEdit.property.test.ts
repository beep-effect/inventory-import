import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

import { TomlEdit, TomlRange } from "@beep/toml/TomlEdit"

describe("edit vocabulary", () => {
  roundTrips("edit encode/decode", TomlEdit)
  roundTrips("range encode/decode", TomlRange)
  it.effect.prop(
    "insertion preserves every untouched byte and edit order",
    [Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
    ([before, content, after]) =>
      Effect.sync(() => {
        const edits = [TomlEdit.make({ offset: before.length, length: 0, content })]
        assert.strictEqual(TomlEdit.applyAll(before + after, edits), before + content + after)
        assert.deepStrictEqual(edits, [TomlEdit.make({ offset: before.length, length: 0, content })])
      }),
    runs
  )
})
