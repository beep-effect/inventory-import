import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"

import { GitHubContent } from "@beep/github/GitHubContent"
import type { GitHubError } from "@beep/github/GitHubError"
import type { Repo } from "@beep/github/Repo"

import { fcRuns } from "./support/fcRuns.ts"
import type { Reply } from "./support/fixtures.ts"
import { harness } from "./support/harness.ts"

const runs = { arbitrary: fcRuns(100) }

describe("GitHubContent text fidelity", () => {
  const repeatedReply: Array<Reply> = [{ status: 200 }]
  const { script, base } = harness(repeatedReply)
  it.layer(GitHubContent.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
    it.effect.prop(
      "base64 reading preserves Unicode text and tolerates whitespace in its wire encoding",
      [Arbitrary.schema(S.String)],
      Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, GitHubError, GitHubContent | Repo> {
        const text = input.toWellFormed()
        const encoded = Base64.encode(text)
        repeatedReply[0] = { status: 200, body: { type: "file", encoding: "base64", content: ` \n${encoded}\t\r\n` } }
        const before = script.count()
        const content = yield* GitHubContent
        const read = yield* content.getFileOption("text.txt", {})
        assertSome(read, text)
        assert.strictEqual(script.count(), before + 1)
      }),
      runs
    )
  })
})
