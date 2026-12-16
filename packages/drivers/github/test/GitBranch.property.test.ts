import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { GitBranch } from "@beep/github/GitBranch"
import type { RecordedCall } from "@beep/github/GitHubClient"
import { GitHubClient } from "@beep/github/GitHubClient"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"

import { fcRuns } from "./support/fcRuns.ts"
import { REPO } from "./support/harness.ts"
import { appendTo, requestedAt } from "./support/services.ts"

const runs = { arbitrary: fcRuns(100) }
const Name = S.String.check(S.isPattern(/^[a-z][a-z0-9]{0,20}$/u))
const requested: Array<RecordedCall> = []
const base = Layer.mergeAll(
  GitHubClient.layerFixture({
    request: {
      "POST /repos/{owner}/{repo}/git/refs": Result.succeed({
        ref: "refs/heads/fixture",
        node_id: "ref-id",
        url: "https://api.github.test/ref",
        object: { type: "commit", sha: "sha", url: "https://api.github.test/commit" }
      }),
      "DELETE /repos/{owner}/{repo}/git/refs/{ref}": Result.succeed("")
    },
    record: appendTo(requested)
  }),
  Repo.layer(REPO)
)

const sentRef = (call: RecordedCall): string => {
  const ref = call.params["ref"]
  return P.isString(ref) ? ref : assert.fail("the call sent no ref")
}

it.layer(GitBranch.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
  it.effect.prop(
    "branch ref formatting is idempotent for all accepted qualifications",
    [Arbitrary.schema(Name)],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const start = A.length(requested)
      const branch = yield* GitBranch
      yield* branch.create(name, "sha")
      yield* branch.create(`heads/${name}`, "sha")
      yield* branch.create(`refs/heads/${name}`, "sha")
      const sent = { owner: "acme", repo: "widget", ref: `refs/heads/${name}`, sha: "sha" }
      const calls = A.drop(requested, start)
      assert.deepStrictEqual(
        A.map(calls, (call) => call.params),
        [sent, sent, sent]
      )
    }),
    runs
  )

  it.effect.prop(
    "parsing a formatted branch ref preserves the branch for removal and reformatting",
    [Arbitrary.schema(Name)],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const start = A.length(requested)
      const branch = yield* GitBranch
      yield* branch.create(name, "sha")
      const fullRef = sentRef(requestedAt(requested, start))
      yield* branch.remove(fullRef)
      const shortRef = sentRef(requestedAt(requested, start + 1))
      assert.strictEqual(shortRef, `heads/${name}`)
      yield* branch.create(shortRef, "sha")
      assert.deepStrictEqual(requestedAt(requested, start + 2).params, requestedAt(requested, start).params)
    }),
    runs
  )
})
