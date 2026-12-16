/**
 * Erase completion compares the upload dates returned by the Worker bucket binding.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import type { EraseBatch } from "@beep/agent-record-model/EraseApi"
import { UnknownValue } from "@beep/schema/Wire"

import { workerScript } from "./support/Worker.fixture.ts"

const digest = Str.repeat(64)("a")
const retiring = "00000000-0000-4000-8000-000000000001"
const published = "00000000-0000-4000-8000-000000000002"

// R2 still stores, lists and deletes the real objects. Only the uploaded dates are deterministic so adjacent
// milliseconds and ties are independent of how quickly Miniflare handles requests.
const fixture = `
  import ingest from "./ingest.mjs"
  function withUploadDate(object) {
    const at = object?.customMetadata?.fixtureUploaded
    if (at === undefined) return object
    return {
      key: object.key,
      etag: object.etag,
      customMetadata: object.customMetadata,
      uploaded: new Date(at),
      text: object.text?.bind(object)
    }
  }
  export default {
    fetch(request, env) {
      const bucket = env.EVIDENCE
      const EVIDENCE = {
        get: async (...args) => withUploadDate(await bucket.get(...args)),
        head: async (...args) => withUploadDate(await bucket.head(...args)),
        list: async (options) => {
          const page = await bucket.list({ ...options, include: ["customMetadata"] })
          return { ...page, objects: page.objects.map(withUploadDate) }
        },
        delete: bucket.delete.bind(bucket),
        put: bucket.put.bind(bucket)
      }
      return ingest.fetch(request, { ...env, EVIDENCE })
    }
  }
`

it.effect(
  "rejects an older publication and removes only older partitions outside the published generation",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const script = yield* workerScript
    const token = Str.repeat(64)("b")
    const worker = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Miniflare(
            convertV4MiniflareOptions({
              modules: [
                { type: "ESModule", path: "fixture.mjs", contents: fixture },
                { type: "ESModule", path: "ingest.mjs", contents: script }
              ],
              compatibilityDate: "2026-11-01",
              compatibilityFlags: ["nodejs_compat"],
              r2Buckets: ["EVIDENCE"],
              bindings: {
                AGENT_RECORD_ADMIN: Str.repeat(64)("c"),
                AGENT_RECORD_REBUILD: Str.repeat(64)("d"),
                AGENT_RECORD_ERASE: token,
                ERASE_PERSON: "operator",
                ERASE_MACHINE: "control"
              }
            })
          )
      ),
      (mf) => Effect.promise(() => mf.dispose())
    )
    const origin = (yield* Effect.promise(() => worker.ready)).origin
    const bucket = yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE"))
    const began = DateTime.makeUnsafe("2031-01-01T12:00:00.000Z")
    const older = DateTime.subtractDuration(began, Duration.millis(1))
    const newer = DateTime.addDuration(began, Duration.millis(1))
    const put = ({
      key,
      text,
      uploaded
    }: {
      readonly key: string
      readonly text: string
      readonly uploaded: DateTime.Utc
    }) =>
      Effect.promise(() => bucket.put(key, text, { customMetadata: { fixtureUploaded: DateTime.formatIso(uploaded) } }))

    const request: EraseBatch.Encoded = {
      operation: digest,
      request: digest,
      revision: digest,
      erased: { kind: "Secret", fingerprint: digest },
      reason: "fixture cleanup",
      edits: [{ key: "evidence/example/one/2031-01-01T12-00-00-000Z-000001/receipts.json", before: digest }]
    }
    const journal = yield* UnknownValue.FromJson.encodeEffect(request)
    yield* put({ key: "erase/current", text: journal, uploaded: began })
    yield* put({ key: `erase/tombstones/${digest}`, text: "present", uploaded: began })
    const olderPart = `witness/${retiring}/older`
    const equalPart = `witness/${retiring}/equal`
    const newerPart = `witness/${retiring}/newer`
    const publishedPart = `witness/${published}/older`
    yield* put({ key: olderPart, text: "old", uploaded: older })
    yield* put({ key: equalPart, text: "equal", uploaded: began })
    yield* put({ key: newerPart, text: "new", uploaded: newer })
    yield* put({ key: publishedPart, text: "current even though older", uploaded: older })

    const finish = Effect.promise(() =>
      worker.dispatchFetch(`${origin}/erase/${digest}/finish?generation=${published}`, {
        method: "POST",
        headers: R.singleton("Authorization", `Bearer ${token}`)
      })
    )
    yield* put({ key: "witness/current", text: published, uploaded: older })
    const refused = yield* finish
    const refusedBody = yield* Effect.promise(() => refused.text())
    strictEqual(refused.status, 409, refusedBody)
    const before = yield* Effect.promise(() => bucket.list({ prefix: `witness/${retiring}/` }))
    strictEqual(before.objects.length, 3)

    yield* put({ key: "witness/current", text: published, uploaded: began })
    const accepted = yield* finish
    strictEqual(accepted.status, 204)
    const after = yield* Effect.promise(() => bucket.list({ prefix: "witness/" }))
    deepStrictEqual(
      A.sort(
        A.map(after.objects, (object) => object.key),
        Str.Order
      ),
      [equalPart, newerPart, publishedPart, "witness/current"]
    )
  }),
  30_000
)
