import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"

import {
  CheckDocument,
  CheckDocumentError,
  CheckDocumentSnapshot,
  CheckDocumentStamp,
  CheckReport
} from "@beep/github-reporting/CheckDocument"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("CheckDocument property floor", () => {
  roundTrips({ name: "CheckReport", schema: CheckReport })
  roundTrips({ name: "CheckDocumentSnapshot", schema: CheckDocumentSnapshot })
  roundTrips({ name: "CheckDocumentError", schema: CheckDocumentError })
  roundTrips({ name: "CheckDocumentStamp", schema: CheckDocumentStamp })
})

describe("CheckDocument properties", () => {
  it.effect.prop(
    "the same run and report reproduce identical document bytes and suppress the second write",
    [Arbitrary.schema(CheckReport)],
    Effect.fnUntraced(function* ([report]): Effect.fn.Return<void, CheckDocumentError> {
      const writes = yield* Ref.make<ReadonlyArray<string>>([])
      const layer = CheckDocument.layer({
        namespace: "properties",
        key: "check",
        stamp: CheckDocumentStamp.make({ at: "2026-01-01T00:00:00Z", runId: "1" }),
        render: () => [["report", report.state]],
        sink: (text) => Ref.update(writes, (all) => [...all, text])
      })
      yield* Effect.scopedWith(
        Effect.fnUntraced(function* (scope): Effect.fn.Return<void, CheckDocumentError> {
          const context = yield* Layer.buildWithScope(layer, scope)
          yield* Effect.gen(function* () {
            const document = yield* CheckDocument
            yield* document.report("check", report)
            const firstOutcome = yield* document.flush
            assert.strictEqual(firstOutcome, "Written")
            const first = yield* Ref.get(writes)
            yield* document.report("check", report)
            const secondOutcome = yield* document.flush
            assert.strictEqual(secondOutcome, "Unchanged")
            const got = yield* Ref.get(writes)
            assert.deepStrictEqual(got, first)
          }).pipe(Effect.provideContext(context))
        })
      )
      assert.strictEqual((yield* Ref.get(writes)).length, 1)
    }),
    runs
  )
})
