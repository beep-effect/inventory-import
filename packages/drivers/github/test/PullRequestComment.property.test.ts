import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentMarker, CommentRecord } from "@beep/github/PullRequestComment"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

describe("PullRequestComment schema and marker properties", () => {
  roundTrips({ name: "CommentMarker", schema: CommentMarker })
  roundTrips({ name: "CommentRecord", schema: CommentRecord })

  it.effect.prop(
    "markers recognize their exact rendering inside an arbitrary body",
    [Arbitrary.schema(CommentMarker), Arbitrary.schema(S.String)],
    ([marker, body]) =>
      Effect.sync(() => {
        assert.strictEqual(marker.html, `<!-- ${marker.namespace}:${marker.key} -->`)
        assertTrue(marker.matches(`${body}\n\n${marker.html}`))
        assert.strictEqual(marker.matches(body), Str.includes(marker.html)(body))
      }),
    { arbitrary: fcRuns(100) }
  )
})
