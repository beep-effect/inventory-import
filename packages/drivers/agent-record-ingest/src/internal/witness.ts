/**
 * Give each reader credential a repository projection of its active machine enrollment.
 *
 * @see {@link witnessHandlers} for the routes that enforce the reader projection
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { Briefing } from "@beep/agent-record-model/Briefing"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import { Sha256 } from "@beep/agent-record-model/Common"
import { WriterGrant } from "@beep/agent-record-model/Ingest"
import { IngestApi } from "@beep/agent-record-model/IngestApi"
import { EvidencePage, WitnessGeneration } from "@beep/agent-record-model/RebuildApi"
import { briefingKey, witnessRepositoryPrefix } from "@beep/agent-record-model/WitnessReadApi"

import type { IngestBindings } from "./bucket.ts"
import { authorizeCredential } from "./bucket.ts"

const failed = () => HttpApiError.InternalServerError.make({})
const missing = () => HttpApiError.NotFound.make({})
const refused = () => HttpApiError.Unauthorized.make({})
const stale = () => HttpApiError.Conflict.make({})
type ReaderFailure =
  | HttpApiError.Unauthorized
  | HttpApiError.Forbidden
  | HttpApiError.InternalServerError
  | HttpApiError.Conflict

const digest = Effect.fn("witness.readerDigest")(function* (
  token: string
): Effect.fn.Return<string, HttpApiError.InternalServerError> {
  const bytes = yield* Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    catch: failed
  })
  return Hex.encode(new Uint8Array(bytes))
})

/**
 * Store reader grants separately. Each read checks that the linked writer is still enrolled for the repository.
 *
 * @see {@link authorizeCredential} for the admin credential check when issuing or revoking a reader grant
 * @category layers
 */
export const witnessHandlers = (env: IngestBindings) => {
  const bucket = env.EVIDENCE
  const text = Effect.fn("witness.readKey")(function* (
    key: string
  ): Effect.fn.Return<string, HttpApiError.NotFound | HttpApiError.InternalServerError> {
    const object = yield* Effect.tryPromise({ try: () => bucket.get(key), catch: failed }).pipe(
      Effect.map(O.fromNullOr)
    )
    if (O.isNone(object)) return yield* missing()
    return yield* Effect.tryPromise({ try: () => object.value.text(), catch: failed })
  })
  const writer = (key: string) =>
    text(`tokens/${key}.json`).pipe(
      Effect.flatMap((json) => WriterGrant.FromJson.decodeEffect(json).pipe(Effect.mapError(failed)))
    )
  const admin = (header: string | undefined) =>
    O.match(O.fromUndefinedOr(header), {
      onNone: () => Effect.fail(refused()),
      onSome: (authorization) =>
        Str.isEmpty(env.AGENT_RECORD_ADMIN)
          ? Effect.fail(refused())
          : authorizeCredential({
              expected: Redacted.make(`Bearer ${env.AGENT_RECORD_ADMIN}`),
              supplied: Redacted.make(authorization)
            })
    })
  const readable = Effect.fn("witness.authorizeReader")(function* (input: {
    readonly authorization: string | undefined
    readonly repository: RepositoryName
  }): Effect.fn.Return<void, ReaderFailure> {
    const header = O.fromUndefinedOr(input.authorization)
    if (O.isNone(header) || !Str.startsWith("Bearer ")(header.value)) return yield* refused()
    const key = yield* digest(Str.slice(7)(header.value))
    const grant = yield* text(`readers/${key}`).pipe(Effect.catchTag("NotFound", () => Effect.fail(refused())))
    const writerDigest = yield* Sha256.decodeEffect(grant).pipe(Effect.mapError(failed))
    const enrollment = yield* writer(writerDigest).pipe(Effect.catchTag("NotFound", () => Effect.fail(refused())))
    if (!A.contains(enrollment.enrollment.repositories, input.repository)) return yield* HttpApiError.Forbidden.make({})
    const journal = yield* Effect.tryPromise({ try: () => bucket.head("erase/current"), catch: failed })
    if (S.is(S.Literal("Active"))(journal?.customMetadata?.state)) {
      const completed = yield* Effect.tryPromise({
        try: () => bucket.head(`erase/complete/${journal.customMetadata?.operation}`),
        catch: failed
      })
      if (O.isNone(O.fromNullOr(completed))) return yield* stale()
    }
  })
  const current = Effect.gen(function* (): Effect.fn.Return<
    {
      readonly witness: WitnessGeneration
      readonly briefings: O.Option<string>
    },
    HttpApiError.InternalServerError
  > {
    const object = yield* Effect.tryPromise({ try: () => bucket.get("witness/current"), catch: failed }).pipe(
      Effect.map(O.fromNullOr)
    )
    if (O.isNone(object)) return { witness: WitnessGeneration.make({}), briefings: O.none() }
    const generation = yield* Effect.tryPromise({ try: () => object.value.text(), catch: failed })
    return {
      witness: WitnessGeneration.make({ generation }),
      briefings: O.fromUndefinedOr(object.value.customMetadata?.briefingsGeneration)
    }
  })
  const select = Effect.fn("witness.selectGeneration")(function* (input: {
    readonly authorization: string | undefined
    readonly repository: RepositoryName
    readonly generation: string
  }): Effect.fn.Return<O.Option<string>, ReaderFailure> {
    yield* readable(input)
    const published = yield* current
    if (published.witness.generation !== input.generation) return yield* stale()
    return published.briefings
  })
  return HttpApiBuilder.group(IngestApi, "witness", (handlers) =>
    handlers
      .handle(
        "issue",
        Effect.fnUntraced(function* ({
          request,
          payload
        }): Effect.fn.Return<
          Redacted.Redacted<string>,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.NotFound
        > {
          yield* admin(request.headers.authorization)
          yield* writer(payload.writer)
          const token = Hex.encode(crypto.getRandomValues(new Uint8Array(32)))
          const key = yield* digest(token)
          const stored = yield* Effect.tryPromise({
            try: () => bucket.put(`readers/${key}`, payload.writer, { onlyIf: { etagDoesNotMatch: "*" } }),
            catch: failed
          })
          if (O.isNone(O.fromNullOr(stored))) return yield* failed()
          return Redacted.make(token)
        })
      )
      .handle("revoke", ({ request, params }) =>
        admin(request.headers.authorization).pipe(
          Effect.andThen(Effect.tryPromise({ try: () => bucket.delete(`readers/${params.digest}`), catch: failed }))
        )
      )
      .handle("current", ({ request, query }) =>
        readable({ authorization: request.headers.authorization, ...query }).pipe(
          Effect.andThen(current),
          Effect.map(({ witness }) => witness)
        )
      )
      .handle("briefing", ({ request, query }) => {
        const { kind, name, ...scope } = query
        return select({ ...scope, authorization: request.headers.authorization }).pipe(
          Effect.flatMap(
            O.match({
              onNone: () => Effect.fail(missing()),
              onSome: (generation) => text(briefingKey({ ...scope, generation, subject: { kind, name } }))
            })
          ),
          Effect.flatMap((body) => Briefing.FromJson.decodeEffect(body).pipe(Effect.mapError(failed)))
        )
      })
      .handle(
        "list",
        Effect.fnUntraced(function* ({ request, query }): Effect.fn.Return<EvidencePage, ReaderFailure> {
          yield* select({ authorization: request.headers.authorization, ...query })
          const prefix = witnessRepositoryPrefix(query)
          const page = yield* Effect.tryPromise({
            try: () =>
              bucket.list(
                O.match(O.fromUndefinedOr(query.cursor), {
                  onNone: () => ({ prefix }),
                  onSome: (cursor) => ({ prefix, cursor })
                })
              ),
            catch: failed
          })
          return EvidencePage.make({
            keys: A.map(page.objects, (object) => Str.slice(prefix.length)(object.key)),
            ...(page.truncated ? { cursor: page.cursor } : {})
          })
        })
      )
      .handle(
        "read",
        Effect.fnUntraced(function* ({
          request,
          query
        }): Effect.fn.Return<Uint8Array, ReaderFailure | HttpApiError.NotFound> {
          yield* select({ authorization: request.headers.authorization, ...query })
          const prefix = witnessRepositoryPrefix(query)
          const object = yield* Effect.tryPromise({
            try: () => bucket.get(`${prefix}${query.table}/${query.partition}`),
            catch: failed
          }).pipe(Effect.map(O.fromNullOr))
          if (O.isNone(object)) return yield* missing()
          const bytes = yield* Effect.tryPromise({ try: () => object.value.arrayBuffer(), catch: failed })
          return new Uint8Array(bytes)
        })
      )
  )
}
