import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertFalse, assertNone, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { InvalidRepoRefError, Repo, RepoRef } from "@beep/github/Repo"
import { UnknownValue } from "@beep/schema/Wire"

import { fcRuns } from "./support/fcRuns.ts"

const ref = RepoRef.make({ owner: "acme", repo: "widget" })

describe("Repo parsing and provisioning", () => {
  it.effect(
    "rejects slashes in either coordinate segment through construction and decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const segment of ["/", "/extra", "extra/", "acme/extra", "extra/\n"]) {
        for (const fields of [
          { owner: segment, repo: "widget" },
          { owner: "acme", repo: segment }
        ]) {
          assertFalse(RepoRef.is(fields))
          assertNone(RepoRef.makeOption(fields))
          const decoded = yield* RepoRef.decodeEffect(fields).pipe(Effect.result)
          assertTrue(Result.isFailure(decoded))
        }
      }
    })
  )

  it.effect(
    "retains whitespace, punctuation, Unicode and control characters other than slash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | InvalidRepoRefError> {
      const fields = { owner: " .@\\é💫\n\u0000 ", repo: "\t?:#\\仓库\r\n " }
      const decoded = yield* RepoRef.decodeEffect(fields)
      const encoded = yield* RepoRef.encodeEffect(decoded)
      assert.deepStrictEqual(encoded, fields)
      const parsed = yield* RepoRef.parse(decoded.slug)
      assert.deepStrictEqual(parsed, decoded)
      assert.deepStrictEqual(RepoRef.make(fields), decoded)
    })
  )

  it.effect.prop(
    "construction agrees with decoding and the slug parses back to the same coordinate",
    [Arbitrary.schema(RepoRef)],
    Effect.fnUntraced(function* ([generated]): Effect.fn.Return<void, S.SchemaError> {
      const fields = { owner: generated.owner, repo: generated.repo }
      const decoded = yield* RepoRef.decodeEffect(fields)
      assert.deepStrictEqual(RepoRef.make(fields), decoded)
      assertSuccess(RepoRef.parseResult(decoded.slug), decoded)
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect(
    "parses exactly two nonempty segments and preserves invalid input in its error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | InvalidRepoRefError> {
      assertSuccess(RepoRef.parseResult("acme/widget"), ref)
      const parsed = yield* RepoRef.parse("acme/widget")
      assert.deepStrictEqual(parsed, ref)
      assert.strictEqual(ref.slug, "acme/widget")
      for (const slug of ["", "widget", "/widget", "acme/", "acme/widget/extra"]) {
        const error = InvalidRepoRefError.make({ input: slug })
        assertFailure(RepoRef.parseResult(slug), error)
        const result = yield* RepoRef.parse(slug).pipe(Effect.result)
        assertFailure(result, error)
        const quoted = yield* UnknownValue.FromJson.encodeEffect(slug)
        assert.strictEqual(error.message, `not an owner/repo slug: ${quoted}`)
      }
    })
  )

  it.layer(Repo.layerFromSlug("acme/widget"), { timeout: "30 seconds" })((it) => {
    it.effect(
      "layerFromSlug supplies the parsed value and provide redirects an operation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Repo> {
        const before = yield* Repo
        assert.deepStrictEqual(before, ref)
        const other = RepoRef.make({ owner: "other", repo: "docs" })
        const redirected = yield* Effect.map(Repo, (value) => value.slug).pipe(Repo.provide(other))
        assert.strictEqual(redirected, "other/docs")
        const after = yield* Repo
        assert.deepStrictEqual(after, ref)
      })
    )
  })

  const provider = ConfigProvider.layer(
    ConfigProvider.fromUnknown({ GITHUB_REPOSITORY: "acme/widget", TARGET: "other/docs" })
  )

  it.layer(Repo.layerFromConfig().pipe(Layer.provide(provider)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "configuration defaults to GITHUB_REPOSITORY",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Repo> {
        const current = yield* Repo
        assert.deepStrictEqual(current, ref)
      })
    )
  })

  it.layer(Repo.layerFromConfig({ name: "TARGET" }).pipe(Layer.provide(provider)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "configuration honors a caller-supplied key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Repo> {
        const current = yield* Repo
        assert.strictEqual(current.slug, "other/docs")
      })
    )
  })
})
