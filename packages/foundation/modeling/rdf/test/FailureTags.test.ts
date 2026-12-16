import { describe, it } from "@effect/vitest"
import { assertExitFailure, assertExitSuccess, assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { mapFailureTags, mapResultFailureTag } from "./helpers/FailureTags.ts"
import { fcRuns } from "./support/fcRuns.ts"

const taggedFailure = (tag: string): { readonly _tag: string } => R.singleton("_tag", tag)

describe("failure tag projection keeps the complete cause, unlike a lossy Exit.mapError", () => {
  it.prop(
    "retains typed failure, defect and interruption reasons together",
    { tag: S.String, defect: S.String, fiberId: S.Int },
    ({ tag, defect, fiberId }) => {
      const cause = Cause.combine(
        Cause.fail(taggedFailure(tag)),
        Cause.combine(Cause.die(defect), Cause.interrupt(fiberId))
      )
      const input = Exit.failCause(cause)
      const expected = Cause.combine(Cause.fail(tag), Cause.combine(Cause.die(defect), Cause.interrupt(fiberId)))
      assertExitFailure(mapFailureTags(input), expected)
    },
    { arbitrary: fcRuns(25) }
  )

  it.prop(
    "preserves successful payloads",
    { value: S.Unknown },
    ({ value }) => {
      assertExitSuccess(mapFailureTags(Exit.succeed(value)), value)
    },
    { arbitrary: fcRuns(25) }
  )

  it.prop(
    "projects Result failures to their tag and keeps successes",
    { tag: S.String, value: S.Unknown },
    ({ tag, value }) => {
      assertFailure(mapResultFailureTag(Result.fail(taggedFailure(tag))), tag)
      assertSuccess(mapResultFailureTag(Result.succeed(value)), value)
    },
    { arbitrary: fcRuns(25) }
  )
})
