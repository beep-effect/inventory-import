import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"

import { InvalidRepoRefError, RepoRef } from "@beep/github/Repo"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("Repo schema and parser properties", () => {
  roundTrips({ name: "RepoRef", schema: RepoRef })
  roundTrips({ name: "InvalidRepoRefError", schema: InvalidRepoRefError })

  it.effect.prop(
    "parsing a formatted slash-free coordinate preserves both segments and formatting is stable",
    [Arbitrary.schema(RepoRef)],
    Effect.fnUntraced(function* ([ref]): Effect.fn.Return<void, InvalidRepoRefError> {
      const parsed = yield* RepoRef.parse(ref.slug)
      assertTrue(RepoRef.equivalence(parsed, ref))
      assert.strictEqual(parsed.slug, ref.slug)
      const reparsed = yield* RepoRef.parse(parsed.slug)
      assert.strictEqual(reparsed.slug, parsed.slug)
    }),
    runs
  )

  it.effect.prop(
    "a slash in either coordinate segment is rejected",
    [Arbitrary.schema(RepoRef)],
    ([ref]) =>
      Effect.sync(() => {
        const ownerSlash = { owner: `${ref.owner}/extra`, repo: ref.repo }
        const repoSlash = { owner: ref.owner, repo: `extra/${ref.repo}` }
        assertFalse(RepoRef.is(ownerSlash))
        assertFalse(RepoRef.is(repoSlash))
        assertNone(RepoRef.makeOption(ownerSlash))
        assertNone(RepoRef.makeOption(repoSlash))
      }),
    runs
  )
})
