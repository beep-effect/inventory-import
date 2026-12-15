import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { RecordedCall } from "@beep/github/GitHubClient"
import { GitHubClient } from "@beep/github/GitHubClient"
import type { GitHubError } from "@beep/github/GitHubError"
import { GitTag, SemverTag, TagRef, versionFromTag } from "@beep/github/GitTag"
import { Repo } from "@beep/github/Repo"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { SemVer } from "@beep/semver/SemVer"

import { fcRuns } from "./support/fcRuns.ts"
import { REPO } from "./support/harness.ts"
import { appendTo, requestedAt } from "./support/services.ts"

const runs = { arbitrary: fcRuns(100) }

describe("GitTag schemas and version extraction", () => {
  roundTrips({ name: "TagRef", schema: TagRef })
  roundTrips({ name: "SemverTag", schema: SemverTag })

  it.effect.prop(
    "version extraction is idempotent and faithful across plain, package and scoped release tags",
    [Arbitrary.schema(SemVer)],
    ([version]) =>
      Effect.sync(() => {
        const text = version.toString()
        for (const tag of [`v${text}`, `pkg@v${text}`, `@scope/pkg@${text}`]) {
          const parsed = versionFromTag(tag)
          assertSome(parsed, text)
          assert.deepStrictEqual(O.flatMap(parsed, versionFromTag), parsed)
          assert.deepStrictEqual(
            O.flatMap(parsed, (value) => versionFromTag(`@scope/pkg@v${value}`)),
            parsed
          )
        }
      }),
    runs
  )
})

const Name = S.String.check(S.isPattern(/^[a-z][a-z0-9]{0,20}$/))
const requested: Array<RecordedCall> = []
const base = Layer.mergeAll(
  GitHubClient.layerFixture({
    record: appendTo(requested),
    request: {
      "POST /repos/{owner}/{repo}/git/refs": Result.succeed({
        ref: "refs/tags/fixture",
        node_id: "ref-id",
        url: "https://api.github.test/ref",
        object: { type: "commit", sha: "sha", url: "https://api.github.test/commit" }
      }),
      "DELETE /repos/{owner}/{repo}/git/refs/{ref}": Result.succeed("")
    }
  }),
  Repo.layer(REPO)
)

describe("GitTag ref formatting", () => {
  it.layer(GitTag.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
    it.effect.prop(
      "tag ref formatting is idempotent across accepted qualifications",
      [Arbitrary.schema(Name)],
      Effect.fnUntraced(function* ([name]): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
        const start = A.length(requested)
        const tags = yield* GitTag
        yield* tags.create(name, "sha")
        yield* tags.create(`tags/${name}`, "sha")
        yield* tags.create(`refs/tags/${name}`, "sha")
        const calls = A.drop(requested, start)
        assert.deepStrictEqual(
          A.map(calls, (call) => call.params.ref),
          [`refs/tags/${name}`, `refs/tags/${name}`, `refs/tags/${name}`]
        )
      }),
      runs
    )

    it.effect.prop(
      "parsing a formatted tag preserves deletion and reformatting fidelity",
      [Arbitrary.schema(Name)],
      Effect.fnUntraced(function* ([name]): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
        const start = A.length(requested)
        const tags = yield* GitTag
        yield* tags.create(name, "sha")
        const full = `refs/tags/${name}`
        assert.strictEqual(requestedAt(requested, start).params.ref, full)
        yield* tags.remove(full)
        const short = `tags/${name}`
        assert.strictEqual(requestedAt(requested, start + 1).params.ref, short)
        yield* tags.create(short, "sha")
        assert.deepStrictEqual(requestedAt(requested, start + 2).params, requestedAt(requested, start).params)
      }),
      runs
    )
  })
})
