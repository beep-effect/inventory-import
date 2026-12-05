/**
 * Publish the generation pointer with the precondition from the last complete generation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { Briefing } from "@beep/agent-record-model/Briefing"
import { IngestApi } from "@beep/agent-record-model/IngestApi"
import { CommitId, Merge } from "@beep/agent-record-model/Outcome"
import { EvidencePage, WitnessGeneration } from "@beep/agent-record-model/RebuildApi"
import { briefingKey, witnessRepositoryPrefix } from "@beep/agent-record-model/WitnessReadApi"

import type { IngestBindings } from "./bucket.ts"
import { authorizeCredential } from "./bucket.ts"

const failed = () => HttpApiError.InternalServerError.make({})
const pointer = "witness/current"

/**
 * Bind the rebuild group to its own secret; every bucket path starts at a fixed prefix.
 *
 * @category constructors
 */
export const rebuildHandlers = (env: IngestBindings) => {
  const authorize = Effect.fn("rebuild.authorize")(function* (
    header: string | undefined
  ): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
    const secret = O.fromUndefinedOr(env.AGENT_RECORD_REBUILD).pipe(O.filter(Str.isNonEmpty))
    const authorization = O.fromUndefinedOr(header)
    if (O.isNone(secret) || O.isNone(authorization)) return yield* HttpApiError.Unauthorized.make({})
    yield* authorizeCredential({
      expected: Redacted.make(`Bearer ${secret.value}`),
      supplied: Redacted.make(authorization.value)
    })
  })
  const bucket = env.EVIDENCE
  const storeOnce = Effect.fn("rebuild.storeOnce")(function* (input: {
    readonly key: string
    readonly body: string | Uint8Array
  }): Effect.fn.Return<void, HttpApiError.InternalServerError | HttpApiError.Conflict> {
    const stored = yield* Effect.tryPromise({
      try: () => bucket.put(input.key, input.body, { onlyIf: { etagDoesNotMatch: "*" } }),
      catch: failed
    })
    if (O.isNone(O.fromNullOr(stored))) return yield* HttpApiError.Conflict.make({})
  })
  // Capture the ETag before any dependent write. The returned effect advances only that version.
  const prepareAdvance = Effect.fn("rebuild.prepareAdvance")(function* (input: {
    readonly key: string
    readonly previous: string | undefined
    readonly briefings: O.Option<"Replace" | "Retain">
  }): Effect.fn.Return<
    (value: string) => Effect.Effect<void, HttpApiError.InternalServerError | HttpApiError.Conflict>,
    HttpApiError.InternalServerError | HttpApiError.Conflict
  > {
    const object = yield* Effect.tryPromise({ try: () => bucket.get(input.key), catch: failed }).pipe(
      Effect.map(O.fromNullOr)
    )
    const previous = O.isNone(object)
      ? undefined
      : yield* Effect.tryPromise({ try: () => object.value.text(), catch: failed })
    if (input.previous !== previous) return yield* HttpApiError.Conflict.make({})
    return Effect.fnUntraced(function* (
      value: string
    ): Effect.fn.Return<void, HttpApiError.InternalServerError | HttpApiError.Conflict> {
      const onlyIf = O.isNone(object) ? { etagDoesNotMatch: "*" } : { etagMatches: object.value.etag }
      const briefingsGeneration = O.contains(input.briefings, "Replace")
        ? O.some(value)
        : O.filter(object, () => O.contains(input.briefings, "Retain")).pipe(
            O.flatMap((current) => O.fromUndefinedOr(current.customMetadata?.briefingsGeneration))
          )
      const stored = yield* Effect.tryPromise({
        try: () =>
          bucket.put(input.key, value, {
            onlyIf,
            ...(O.isSome(briefingsGeneration)
              ? { customMetadata: { briefingsGeneration: briefingsGeneration.value } }
              : {})
          }),
        catch: failed
      })
      if (O.isNone(O.fromNullOr(stored))) return yield* HttpApiError.Conflict.make({})
    })
  })
  return HttpApiBuilder.group(IngestApi, "rebuild", (handlers) =>
    handlers
      .handle("checkpoint", ({ query, request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(
            Effect.tryPromise({ try: () => bucket.get(`outcomes/${query.repository}/checkpoint`), catch: failed }).pipe(
              Effect.map(O.fromNullOr)
            )
          ),
          Effect.flatMap((object) =>
            O.isNone(object)
              ? Effect.succeed(null)
              : Effect.tryPromise({ try: () => object.value.text(), catch: failed }).pipe(
                  Effect.flatMap(S.decodeEffect(CommitId)),
                  Effect.mapError(failed)
                )
          )
        )
      )
      .handle(
        "record",
        Effect.fnUntraced(function* ({
          query,
          payload,
          request
        }): Effect.fn.Return<
          boolean,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict
        > {
          yield* authorize(request.headers.authorization)
          const root = `outcomes/${payload.repository}`
          const key = `${root}/checkpoint`
          const advance = yield* prepareAdvance({ key, previous: query.previous, briefings: O.none() })
          const text = yield* S.encodeEffect(S.fromJsonString(Merge))(payload).pipe(Effect.mapError(failed))
          // A retry after a lost checkpoint write keeps the first observation for this commit.
          const created = yield* Effect.tryPromise({
            try: () => bucket.put(`${root}/merges/${payload.merge}.json`, text, { onlyIf: { etagDoesNotMatch: "*" } }),
            catch: failed
          })
          yield* advance(payload.merge)
          return O.isSome(O.fromNullOr(created))
        })
      )
      .handle("list", ({ query, request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(
            Effect.tryPromise({ try: () => bucket.list({ prefix: "evidence/", ...query }), catch: failed })
          ),
          Effect.map((page) =>
            EvidencePage.make({
              keys: A.map(page.objects, (object) => object.key),
              ...(page.truncated ? { cursor: page.cursor } : {})
            })
          )
        )
      )
      .handle("read", ({ query, request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(
            Effect.tryPromise({
              try: () => bucket.get(`evidence/${query.person}/${query.machine}/${query.run}/${query.file}`),
              catch: failed
            }).pipe(Effect.map(O.fromNullOr))
          ),
          Effect.flatMap(
            Effect.fnUntraced(function* (object): Effect.fn.Return<
              Uint8Array,
              HttpApiError.NotFound | HttpApiError.InternalServerError
            > {
              if (O.isNone(object)) return yield* HttpApiError.NotFound.make({})
              const bytes = yield* Effect.tryPromise({ try: () => object.value.arrayBuffer(), catch: failed })
              return new Uint8Array(bytes)
            })
          )
        )
      )
      .handle("current", ({ request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(
            Effect.tryPromise({ try: () => bucket.get(pointer), catch: failed }).pipe(Effect.map(O.fromNullOr))
          ),
          Effect.flatMap((object) =>
            O.isNone(object)
              ? Effect.succeed(WitnessGeneration.make({}))
              : Effect.tryPromise({ try: () => object.value.text(), catch: failed }).pipe(
                  Effect.map((generation) => WitnessGeneration.make({ generation }))
                )
          )
        )
      )
      .handle("briefing", ({ query, payload, request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(S.encodeEffect(S.fromJsonString(Briefing))(payload).pipe(Effect.mapError(failed))),
          Effect.flatMap((body) => storeOnce({ key: briefingKey({ ...query, ...payload }), body }))
        )
      )
      .handle("partition", ({ query, payload, request }) => {
        const prefix = O.match(O.fromUndefinedOr(query.repository), {
          onNone: () => `witness/${query.generation}/`,
          onSome: (repository) => witnessRepositoryPrefix({ generation: query.generation, repository })
        })
        return authorize(request.headers.authorization).pipe(
          Effect.andThen(storeOnce({ key: `${prefix}${query.table}/${query.partition}`, body: payload }))
        )
      })
      .handle(
        "publish",
        Effect.fnUntraced(function* ({
          query,
          request
        }): Effect.fn.Return<
          void,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict
        > {
          yield* authorize(request.headers.authorization)
          const advance = yield* prepareAdvance({
            key: pointer,
            previous: query.previous,
            briefings: O.fromUndefinedOr(query.briefings)
          })
          yield* advance(query.generation)
        })
      )
  )
}
