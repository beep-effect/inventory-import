/**
 * What crosses between a tab and the worker, and what the feed sends, is read back as it was written.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { Command, Enrollment, Reply, Start, comparedAtOnce } from "@inventory/catalog-local/Draft"

const { Serve } = Start.cases
const schemas: R.ReadonlyRecord<string, S.Codec<unknown, unknown>> = {
  Compare: Command.cases.Compare,
  Compared: Reply.cases.Compared,
  Start
}

describe("what a tab and the worker say to each other", () => {
  for (const [name, schema] of R.toEntries(schemas))
    it.effect(
      `${name} is written and read back as itself`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* new TestSchema.Asserts(schema).verifyRoundTripEffect()
      })
    )

  it.effect(
    "reads a start without the feed as one that does not offer it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const enrollment = { scope: Str.repeat("a", 64), grant: "9b2f6c1e-4d1a-4c7e-8f0b-2a6d5e3c1b7a" }
      const offered = yield* S.encodeEffect(Serve)(Serve.make({ enrollment: Enrollment.make(enrollment), feed: true }))
      const start = yield* S.decodeEffect(Serve)(Struct.omit(offered, ["feed"]))
      expect(start.feed).toBe(false)
    })
  )

  it.effect(
    "refuses more keys than one question may hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const reads = (count: number) =>
        Effect.isSuccess(S.decodeEffect(Command.cases.Compare.fields.skus)(A.makeBy(count, (n) => `S-${n}`)))
      const most = yield* reads(comparedAtOnce)
      const over = yield* reads(comparedAtOnce + 1)
      expect([most, over]).toEqual([true, false])
    })
  )
})
