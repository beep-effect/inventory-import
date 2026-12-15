import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { AppliedSettings, repositoryPatch, transformSecurityAndAnalysis } from "@beep/github/GitHubRepository"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

class PatchValues extends S.Opaque<PatchValues, { readonly brand: unique symbol }>()(
  S.Struct({ has_wiki: S.Boolean, description: S.String })
) {}

// literal-case: GitHub's API words
const SecurityStatusValues = S.Literals(["enabled", "disabled"])

describe("GitHubRepository property floor", () => {
  roundTrips({ name: "AppliedSettings", schema: AppliedSettings })

  it.effect.prop(
    "repository patch normalization is idempotent and preserves configured values",
    [Arbitrary.schema(PatchValues)],
    ([value]) =>
      Effect.sync(() => {
        const configured = { has_wiki: value.has_wiki, description: value.description }
        const patch = repositoryPatch({
          has_wiki: value.has_wiki,
          description: value.description,
          has_issues: undefined
        })
        assert.deepStrictEqual(patch, configured)
        assert.deepStrictEqual(repositoryPatch(patch), patch)
      }),
    runs
  )

  it.effect.prop(
    "security status normalization is idempotent and faithful to both accepted shapes",
    [Arbitrary.schema(SecurityStatusValues)],
    ([status]) =>
      Effect.sync(() => {
        const expected = { secret_scanning: { status } }
        const normalized = transformSecurityAndAnalysis({ secret_scanning: status })
        assert.deepStrictEqual(normalized, O.some(expected))
        assert.deepStrictEqual(O.flatMap(normalized, transformSecurityAndAnalysis), O.some(expected))
        assert.deepStrictEqual(transformSecurityAndAnalysis(expected), normalized)
      }),
    runs
  )
})
