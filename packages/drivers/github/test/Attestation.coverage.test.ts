import { assert, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"

import type { AttestationListOptions } from "@beep/github/Attestation"
import { Attestation, AttestationRecord } from "@beep/github/Attestation"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"

import { defectMessage } from "./support/fixtures.ts"
import { REPO, harness } from "./support/harness.ts"

const inRepo = Repo.provide(REPO)

it.effect(
  "both unstubbed operations name themselves",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const service = Attestation.makeTest()
    const upload = yield* service.upload({}).pipe(inRepo, defectMessage)
    assert.match(upload, /Attestation.makeTest: upload/)
    const listed = yield* service.listForSubject("abc", {}).pipe(inRepo, defectMessage)
    assert.match(listed, /Attestation.makeTest: listForSubject/)
  })
)

it.layer(Attestation.layerTest(), { timeout: "30 seconds" })((it) => {
  it.effect(
    "default layer retains fail-loud behavior",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Attestation> {
      const service = yield* Attestation
      const message = yield* service.listForSubject("abc", {}).pipe(inRepo, defectMessage)
      assert.match(message, /listForSubject/)
    })
  )
})

it.layer(
  Layer.mergeAll(
    Attestation.layerTest({
      upload: () => Effect.succeed(AttestationRecord.make({ url: "stub" })),
      listForSubject: dual(2, (_self: string, _options: AttestationListOptions.Encoded) => Effect.succeed([]))
    }),
    Repo.layer(REPO)
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "overrides survive layer construction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const service = yield* Attestation
      const uploaded = yield* service.upload({})
      assert.strictEqual(uploaded.url, "stub")
      const listed = yield* service.listForSubject("abc", {})
      assert.deepStrictEqual(listed, [])
    })
  )
})

const { base, script } = harness([
  { status: 201, body: {} },
  { status: 200, body: {} },
  { status: 200, body: { attestations: [{ id: 9 }, {}, { bundle_url: "", predicate_type: "p" }] } },
  { status: 403, body: { message: "Forbidden" } }
])

it.layer(Attestation.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "handles absent IDs and lists, falls back to ID URLs, omits unusable entries and propagates errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const service = yield* Attestation
      const uploaded = yield* service.upload({ payload: "signed" })
      assert.deepStrictEqual(uploaded, AttestationRecord.make({ url: "https://github.com/acme/widget/attestations/" }))
      const none = yield* service.listForSubject("abc", {})
      assert.deepStrictEqual(none, [])
      const entries = yield* service.listForSubject("sha256:abc", { predicateType: "p" })
      assert.deepStrictEqual(
        A.map(entries, (entry) => ({ url: entry.url, predicateType: entry.predicateType })),
        [
          { url: "https://github.com/acme/widget/attestations/9", predicateType: undefined },
          { url: "", predicateType: "p" }
        ]
      )
      assert.strictEqual(script.queryOf(2).get("predicate_type"), "p")
      const denied = yield* service.listForSubject("abc", {}).pipe(Effect.result)
      assertFailure(
        Result.mapError(denied, (error) => error.status),
        403
      )
    })
  )
})
