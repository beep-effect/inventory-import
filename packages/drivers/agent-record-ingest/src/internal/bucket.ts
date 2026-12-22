/**
 * Every evidence write carries its precondition into the bucket operation.
 *
 * @see {@link bucketLayer} for the conditional writes and grant store
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"
import * as HttpApiError from "effect/http-api/HttpApiError"

import type { R2Bucket } from "@cloudflare/workers-types"

import { Harness } from "@beep/agent-record-model/Common"
import { Enrollment } from "@beep/agent-record-model/Evidence"
import { WriterGrant, evidenceKey } from "@beep/agent-record-model/Ingest"

import type { WriterTokensShape } from "./writerTokens.ts"
import { WriterTokens } from "./writerTokens.ts"

const failed = () => HttpApiError.InternalServerError.make({})
const refused = () => HttpApiError.Unauthorized.make({})
const hash = (secret: string) =>
  Effect.tryPromise({ try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)), catch: failed })
const digestOf = (secret: string) => hash(secret).pipe(Effect.map((buffer) => Hex.encode(new Uint8Array(buffer))))

// Keeping grants in `R2Bucket` gives `identify` strongly consistent reads after `revoke`.
const grantKey = (digest: string) => `tokens/${digest}.json`

/**
 * Verify the supplied credential without comparing variable-length secret strings.
 *
 * @see {@link authorizeBearer} for routes that receive an Authorization header
 * @category programs
 */
export const authorizeCredential = Effect.fn("agentRecord.authorizeCredential")(function* (input: {
  readonly expected: Redacted.Redacted<string>
  readonly supplied: Redacted.Redacted<string>
}): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
  const expected = yield* pipe(input.expected, Redacted.value, hash)
  const received = yield* pipe(input.supplied, Redacted.value, hash)
  const a = new Uint8Array(expected)
  const b = new DataView(received)
  const difference = a.reduce((difference, byte, index) => difference | (byte ^ b.getUint8(index)), 0)
  if (difference !== 0 || pipe(input.expected, Redacted.value, Str.isEmpty)) return yield* refused()
})

/**
 * The check of a route group's bearer header against the group's own secret, traced under `name`.
 *
 * **Details**
 *
 * No secret configured, or no header, is unauthorized; otherwise the header must be `Bearer <secret>`, compared with
 * {@link authorizeCredential}.
 *
 * @category constructors
 */
export const authorizeBearer = (input: { readonly name: string; readonly secret: string | undefined }) =>
  Effect.fn(input.name)(function* (
    header: string | undefined
  ): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
    const secret = O.fromUndefinedOr(input.secret).pipe(O.filter(Str.isNonEmpty))
    const authorization = O.fromUndefinedOr(header)
    if (O.isNone(secret) || O.isNone(authorization)) return yield* HttpApiError.Unauthorized.make({})
    yield* authorizeCredential({
      expected: Redacted.make(`Bearer ${secret.value}`),
      supplied: Redacted.make(authorization.value)
    })
  })

/**
 * List keys in bucket order, following the continuation cursor even after an empty page.
 *
 * @category programs
 */
export const listKeys = ({ bucket, prefix }: { readonly bucket: R2Bucket; readonly prefix: string }) =>
  Stream.paginate(O.none<string>(), (cursor) =>
    Effect.tryPromise({
      try: () => bucket.list({ prefix, ...(O.isSome(cursor) ? { cursor: cursor.value } : {}) }),
      catch: failed
    }).pipe(
      Effect.map((page) => [
        A.map(page.objects, (object) => object.key),
        page.truncated ? O.some(O.some(page.cursor)) : O.none()
      ])
    )
  ).pipe(Stream.runCollect)

/**
 * Bindings passed to the fetch entry point.
 *
 * @see {@link bucketLayer} for the services built from these bindings
 * @category models
 */
export interface IngestBindings {
  readonly EVIDENCE: R2Bucket
  readonly AGENT_RECORD_ERASE?: string
  readonly ERASE_PERSON?: string
  readonly ERASE_MACHINE?: string
  readonly AGENT_RECORD_REBUILD?: string
  readonly AGENT_LOOP?: string
  readonly AGENT_RECORD_ADMIN: string
}

/**
 * The grant store and evidence writes share the Worker's bucket.
 *
 * @see {@link IngestBindings} for the bucket and credentials this layer needs
 * @see {@link WriterTokens} for the operations the layer supplies
 * @category layers
 */
export const bucketLayer = (env: IngestBindings) =>
  Layer.effect(
    WriterTokens,
    Effect.gen(function* (): Effect.fn.Return<WriterTokensShape, Config.ConfigError> {
      const admin = yield* Config.Redacted("AGENT_RECORD_ADMIN").parse(
        ConfigProvider.fromUnknown({ AGENT_RECORD_ADMIN: env.AGENT_RECORD_ADMIN })
      )
      const identify: WriterTokensShape["identify"] = Effect.fnUntraced(function* (credential): Effect.fn.Return<
        Enrollment,
        HttpApiError.Unauthorized | HttpApiError.InternalServerError
      > {
        const digest = yield* pipe(credential, Redacted.value, digestOf)
        const object = yield* Effect.tryPromise({ try: () => env.EVIDENCE.get(grantKey(digest)), catch: failed }).pipe(
          Effect.map(O.fromNullOr)
        )
        if (O.isNone(object)) return yield* refused()
        const text = yield* Effect.tryPromise({ try: () => object.value.text(), catch: failed })
        const grant = yield* WriterGrant.FromJson.decodeEffect(text).pipe(Effect.mapError(failed))
        return Enrollment.make(grant.enrollment)
      })
      const issue: WriterTokensShape["issue"] = Effect.fnUntraced(function* ({
        credential,
        enrollment
      }): Effect.fn.Return<Redacted.Redacted<string>, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
        yield* authorizeCredential({ expected: admin, supplied: credential })
        const token = Hex.encode(crypto.getRandomValues(new Uint8Array(32)))
        const digest = yield* digestOf(token)
        const issuedAt = yield* DateTime.now
        const text = yield* WriterGrant.FromJson.encodeEffect(
          WriterGrant.make({ enrollment, issuedAt, harnesses: [Harness.Enum.ClaudeCode] })
        ).pipe(Effect.mapError(failed))
        const stored = yield* Effect.tryPromise({
          try: () => env.EVIDENCE.put(grantKey(digest), text, { onlyIf: { etagDoesNotMatch: "*" } }),
          catch: failed
        }).pipe(Effect.map(O.fromNullOr))
        if (O.isNone(stored)) return yield* failed()
        return Redacted.make(token)
      })
      const revoke: WriterTokensShape["revoke"] = Effect.fnUntraced(function* ({
        credential,
        digest
      }): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
        yield* authorizeCredential({ expected: admin, supplied: credential })
        yield* Effect.tryPromise({ try: () => env.EVIDENCE.delete(grantKey(digest)), catch: failed })
      })
      const append: WriterTokensShape["append"] = Effect.fnUntraced(function* ({
        credential,
        run,
        file,
        bytes
      }): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict> {
        const sender = yield* identify(credential)
        const key = evidenceKey({ sender, run, file })
        const journal = yield* Effect.tryPromise({ try: () => env.EVIDENCE.head("erase/current"), catch: failed })
        if (S.is(S.Literal("Active"))(journal?.customMetadata?.state)) {
          const complete = yield* Effect.tryPromise({
            try: () => env.EVIDENCE.head(`erase/complete/${journal?.customMetadata?.operation}`),
            catch: failed
          })
          if (O.isNone(O.fromNullOr(complete))) return yield* failed()
        }
        const sealed = yield* Effect.tryPromise({ try: () => env.EVIDENCE.head(`erase/sealed/${key}`), catch: failed })
        if (O.isSome(O.fromNullOr(sealed))) return yield* HttpApiError.Conflict.make({})
        const receivedAt = yield* Effect.map(DateTime.now, DateTime.formatIso)
        const stored = yield* Effect.tryPromise({
          try: () =>
            env.EVIDENCE.put(key, bytes, {
              onlyIf: { etagDoesNotMatch: "*" },
              customMetadata: { person: sender.person, machine: sender.machine, receivedAt }
            }),
          catch: failed
        }).pipe(Effect.map(O.fromNullOr))
        if (O.isNone(stored)) return yield* HttpApiError.Conflict.make({})
        const finalSeal = yield* Effect.tryPromise({
          try: () => env.EVIDENCE.head(`erase/sealed/${key}`),
          catch: failed
        })
        if (O.isSome(O.fromNullOr(finalSeal))) {
          yield* Effect.tryPromise({ try: () => env.EVIDENCE.delete(key), catch: failed })
          return yield* HttpApiError.Conflict.make({})
        }
      })
      return WriterTokens.of({ issue, revoke, identify, append })
    })
  )
