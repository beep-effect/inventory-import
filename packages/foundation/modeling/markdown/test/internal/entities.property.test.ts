import { it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { decodeEntity } from "../../src/internal/entities.ts"
import { ENTITY_MAP } from "../../src/internal/entityMap.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const scalar = S.Int.check(S.isBetween({ minimum: 1, maximum: 0x10ffff })).check(
  S.makeFilter((code) => !Num.between({ minimum: 0xd800, maximum: 0xdfff })(code))
)

it.effect.prop(
  "decimal and hexadecimal references decode identically and retain their scalar under re-encoding",
  [Arbitrary.schema(scalar)],
  ([code]) =>
    Effect.sync(() => {
      const value = String.fromCodePoint(code)
      assertSome(decodeEntity(`&#${code};`), value)
      assertSome(decodeEntity(`&#x${code.toString(16)};`), value)
      assertSome(decodeEntity(`&#X${code.toString(16)};`), value)
      const decoded = decodeEntity(`&#${code};`)
      assertSome(decoded, value)
      assertSome(decodeEntity(`&#${O.getOrThrow(Str.codePointAt(decoded.value, 0))};`), value)
    }),
  runs
)

it.effect.prop(
  "named references agree with the HTML5 table and preserve multi-codepoint values",
  // literal-case: CommonMark, GFM, and mdast specification spellings
  [Arbitrary.schema(S.Literals([...HashMap.keys(ENTITY_MAP)]))],
  ([name]) =>
    Effect.sync(() => {
      const value = HashMap.get(ENTITY_MAP, name).pipe(O.getOrThrow)
      assertSome(decodeEntity(`&${name};`), value)
      assertNone(decodeEntity(`&${name}`))
    }),
  runs
)
