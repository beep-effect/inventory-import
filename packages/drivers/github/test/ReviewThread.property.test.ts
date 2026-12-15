import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import {
  DiffSide,
  ReviewThreadActor,
  ReviewThreadComment,
  ReviewThreadNode,
  ReviewThreadPage,
  ReviewThreadPageInfo,
  ReviewThreads,
  isOutstanding
} from "@beep/github/ReviewThread"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const OptionalLogin = S.Option(S.String)

describe("ReviewThread schema properties", () => {
  roundTrips({ name: "DiffSide", schema: DiffSide })
  roundTrips({ name: "ReviewThreadActor", schema: ReviewThreadActor })
  roundTrips({ name: "ReviewThreadComment", schema: ReviewThreadComment })
  roundTrips({ name: "ReviewThreadNode", schema: ReviewThreadNode })
  roundTrips({ name: "ReviewThreadPageInfo", schema: ReviewThreadPageInfo })
  roundTrips({ name: "ReviewThreadPage", schema: ReviewThreadPage })
  roundTrips({ name: "ReviewThreads", schema: ReviewThreads })

  it.effect.prop(
    "every unresolved thread is outstanding whoever the author is",
    [Arbitrary.schema(ReviewThreadNode), Arbitrary.schema(OptionalLogin)],
    ([thread, author]) =>
      Effect.sync(() => {
        const unresolved = ReviewThreadNode.make(Struct.assign(thread, { isResolved: false }))
        assertTrue(isOutstanding(unresolved, author))
      }),
    runs
  )

  it.effect.prop(
    "a resolved thread with an unknown pull request author is never outstanding",
    [Arbitrary.schema(ReviewThreadNode)],
    ([thread]) =>
      Effect.sync(() => {
        const resolved = ReviewThreadNode.make(Struct.assign(thread, { isResolved: true }))
        assert.isFalse(isOutstanding(resolved, O.none()))
      }),
    runs
  )
})
