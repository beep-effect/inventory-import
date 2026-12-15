import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  Annotation,
  AnnotationLevel,
  CheckConclusion,
  CheckRunOutput,
  CheckRunRef,
  CheckRunVerdict
} from "@beep/github/CheckRun"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"
import { viaJson } from "./support/services.ts"

const utf8Length = (value: string): number => new TextEncoder().encode(value).byteLength

const WIDE_CHARACTERS: ReadonlyArray<string> = ["a", "é", "│", "🦋", "�"]

describe("CheckRun schema property floor", () => {
  roundTrips({ name: "CheckConclusion", schema: CheckConclusion })
  roundTrips({ name: "AnnotationLevel", schema: AnnotationLevel })
  roundTrips({ name: "Annotation", schema: Annotation })
  roundTrips({ name: "CheckRunOutput", schema: CheckRunOutput })
  roundTrips({ name: "CheckRunRef", schema: CheckRunRef })
  roundTrips({ name: "CheckRunVerdict", schema: CheckRunVerdict })
})

describe("CheckRunOutput.truncated", () => {
  it.effect.prop(
    "is idempotent and keeps an output that already fits",
    [Arbitrary.schema(CheckRunOutput)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const once = value.truncated()
      assert.isTrue(CheckRunOutput.equivalence(once.truncated(), once))
      const decoded = yield* viaJson({ schema: CheckRunOutput, value: once })
      assert.isTrue(CheckRunOutput.equivalence(decoded.truncated(), once))
      assert.strictEqual(once.title, value.title)
      assert.isAtMost(utf8Length(once.summary), CheckRunOutput.LIMIT_BYTES)
      if (utf8Length(value.summary) <= CheckRunOutput.LIMIT_BYTES) assert.strictEqual(once.summary, value.summary)
      if (P.isNotUndefined(value.text)) {
        const text = P.isNotUndefined(once.text) ? once.text : ""
        assert.isAtMost(utf8Length(text), CheckRunOutput.LIMIT_BYTES)
        if (utf8Length(value.text) <= CheckRunOutput.LIMIT_BYTES) assert.strictEqual(once.text, value.text)
      }
      assert.deepStrictEqual(
        O.fromUndefinedOr(once.annotations),
        O.map(O.fromUndefinedOr(value.annotations), A.take(CheckRunOutput.MAX_ANNOTATIONS))
      )
    }),
    { arbitrary: fcRuns(100) }
  )

  for (const character of WIDE_CHARACTERS) {
    it.effect(
      `cuts an oversized output of "${character}" on a whole character and stays stable`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const budget = CheckRunOutput.LIMIT_BYTES - utf8Length(CheckRunOutput.NOTICE)
        const prefix = Str.repeat(Math.floor(budget / utf8Length(character)))(character)
        const value = CheckRunOutput.make({
          title: "budget",
          summary: `${prefix}${Str.repeat(100)(character)}`,
          text: `${prefix}${Str.repeat(100)(character)}`
        })
        const once = value.truncated()
        assert.strictEqual(once.summary, `${prefix}${CheckRunOutput.NOTICE}`)
        assert.strictEqual(once.text, `${prefix}${CheckRunOutput.NOTICE}`)
        assert.isAtMost(utf8Length(once.summary), CheckRunOutput.LIMIT_BYTES)
        assert.isTrue(CheckRunOutput.equivalence(once.truncated(), once))
        const decoded = yield* viaJson({ schema: CheckRunOutput, value: once })
        assert.isTrue(CheckRunOutput.equivalence(decoded.truncated(), once))
      })
    )
  }
})
