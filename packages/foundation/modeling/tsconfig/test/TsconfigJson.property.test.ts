import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  FallbackPolling,
  Reference,
  TsconfigJson,
  TsconfigJsonFromString,
  TsconfigParseError,
  TypeAcquisition,
  WatchDirectory,
  WatchFile,
  WatchOptions
} from "@beep/tsconfig/TsconfigJson"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("TsconfigJson property floor", () => {
  roundTrips({ name: "WatchFile", schema: WatchFile })
  roundTrips({ name: "WatchDirectory", schema: WatchDirectory })
  roundTrips({ name: "FallbackPolling", schema: FallbackPolling })
  roundTrips({ name: "Reference", schema: Reference })
  roundTrips({ name: "WatchOptions", schema: WatchOptions })
  roundTrips({ name: "TypeAcquisition", schema: TypeAcquisition })
  roundTrips({ name: "TsconfigJson", schema: TsconfigJson })
  roundTrips({ name: "TsconfigJsonFromString", schema: TsconfigJsonFromString })
  roundTrips({ name: "TsconfigParseError", schema: TsconfigParseError })
})

it.effect.prop(
  "JSONC parsing preserves values, comments and trailing commas are accepted, rendering is stable",
  [Arbitrary.schema(TsconfigJsonFromString)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(TsconfigJsonFromString)(value)
    const commented = `/* config */ ${Str.slice(0, -1)(encoded)}${Str.replace(/^\s+|\s+$/g, "")(encoded) === "{}" ? "" : ","}} // end`
    const parsed = yield* S.decodeEffect(TsconfigJsonFromString)(commented)
    assertTrue(TsconfigJson.equivalence(parsed, value))
    const formatted = yield* S.encodeEffect(TsconfigJsonFromString)(parsed)
    const reparsed = yield* S.decodeEffect(TsconfigJsonFromString)(formatted)
    assertTrue(TsconfigJson.equivalence(reparsed, parsed))
    const value2 = yield* S.encodeEffect(TsconfigJsonFromString)(reparsed)
    assert.strictEqual(value2, formatted)
  }),
  runs
)
