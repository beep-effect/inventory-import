/**
 * The agent loop's group: only the loop's own secret opens it, and every key it touches starts with `loop/`. The
 * Worker, not the loop, names the key a candidate is kept under, a key already kept is never overwritten, and a
 * candidate whose session or segment an erase removed is never kept again.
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

import { PutResult } from "@beep/agent-record-model/CandidateStore"
import { ObjectKey } from "@beep/agent-record-model/Evidence"
import { IngestApi } from "@beep/agent-record-model/IngestApi"
import {
  ReplayCandidate,
  candidateKey,
  candidatePrefix,
  erasedSegmentMark,
  erasedSessionMark,
  loopPrefix
} from "@beep/agent-record-model/ReplayCandidate"

import type { IngestBindings } from "./bucket.ts"
import { authorizeCredential } from "./bucket.ts"

const failed = () => HttpApiError.InternalServerError.make({})
const CandidateJson = S.fromJsonString(ReplayCandidate)

/**
 * Bind the loop group to its own secret; a bucket path outside `loop/` is never reached.
 *
 * @category layers
 */
export const loopHandlers = (env: IngestBindings) => {
  const bucket = env.EVIDENCE
  const authorize = Effect.fn("loop.authorize")(function* (
    header: string | undefined
  ): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
    const secret = O.fromUndefinedOr(env.AGENT_LOOP).pipe(O.filter(Str.isNonEmpty))
    const authorization = O.fromUndefinedOr(header)
    if (O.isNone(secret) || O.isNone(authorization)) return yield* HttpApiError.Unauthorized.make({})
    yield* authorizeCredential({
      expected: Redacted.make(`Bearer ${secret.value}`),
      supplied: Redacted.make(authorization.value)
    })
  })
  const marked = (key: string) =>
    Effect.tryPromise({ try: () => bucket.head(key), catch: failed }).pipe(
      Effect.map((object) => O.isSome(O.fromNullOr(object)))
    )
  const erased = Effect.fn("loop.erased")(function* (
    candidate: ReplayCandidate
  ): Effect.fn.Return<boolean, HttpApiError.InternalServerError> {
    if (yield* marked(erasedSessionMark(candidate.session))) return true
    for (const sha256 of candidate.segments) if (yield* marked(erasedSegmentMark(sha256))) return true
    return false
  })
  const listAll = Effect.fn("loop.listAll")(function* (
    prefix: string
  ): Effect.fn.Return<ReadonlyArray<string>, HttpApiError.InternalServerError> {
    const keys: Array<string> = []
    let cursor = O.none<string>()
    do {
      const page = yield* Effect.tryPromise({
        try: () => bucket.list({ prefix, ...(O.isSome(cursor) ? { cursor: cursor.value } : {}) }),
        catch: failed
      })
      keys.push(...A.map(page.objects, (object) => object.key))
      cursor = page.truncated ? O.some(page.cursor) : O.none()
    } while (O.isSome(cursor))
    return keys
  })
  return HttpApiBuilder.group(IngestApi, "loop", (handlers) =>
    handlers
      .handle(
        "put",
        Effect.fnUntraced(function* ({
          payload,
          request
        }): Effect.fn.Return<PutResult, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
          yield* authorize(request.headers.authorization)
          if (yield* erased(payload)) return PutResult.Enum.Erased
          const text = yield* S.encodeEffect(CandidateJson)(payload).pipe(Effect.mapError(failed))
          const stored = yield* Effect.tryPromise({
            try: () => bucket.put(candidateKey(payload), text, { onlyIf: { etagDoesNotMatch: "*" } }),
            catch: failed
          })
          return O.isSome(O.fromNullOr(stored)) ? PutResult.Enum.Written : PutResult.Enum.AlreadyStored
        })
      )
      .handle(
        "keys",
        Effect.fnUntraced(function* ({
          query,
          request
        }): Effect.fn.Return<ReadonlyArray<ObjectKey>, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
          yield* authorize(request.headers.authorization)
          const keys = yield* listAll(candidatePrefix(query.repository))
          return yield* S.decodeEffect(S.Array(ObjectKey))(keys).pipe(Effect.mapError(failed))
        })
      )
      .handle(
        "get",
        Effect.fnUntraced(function* ({
          query,
          request
        }): Effect.fn.Return<
          ReplayCandidate,
          HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.NotFound | HttpApiError.BadRequest
        > {
          yield* authorize(request.headers.authorization)
          if (!Str.startsWith(loopPrefix)(query.key)) return yield* HttpApiError.BadRequest.make({})
          const object = yield* Effect.tryPromise({ try: () => bucket.get(query.key), catch: failed }).pipe(
            Effect.map(O.fromNullOr)
          )
          if (O.isNone(object)) return yield* HttpApiError.NotFound.make({})
          const text = yield* Effect.tryPromise({ try: () => object.value.text(), catch: failed })
          const candidate = yield* S.decodeEffect(CandidateJson)(text).pipe(Effect.mapError(failed))
          if (yield* erased(candidate)) return yield* HttpApiError.NotFound.make({})
          return candidate
        })
      )
  )
}
