/**
 * Publish the generation pointer with the precondition from the last complete generation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { IngestApi } from "@beep/agent-record-model/IngestApi"
import { EvidencePage, WitnessGeneration } from "@beep/agent-record-model/RebuildApi"

import type { IngestBindings } from "../Bucket.service.ts"

const failed = () => HttpApiError.InternalServerError.make({})
const io = <T>(run: () => Promise<T>) => Effect.tryPromise({ try: run, catch: failed })
const pointer = "witness/current"
const hash = (value: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))

/** Bind the rebuild group to its own secret; every bucket path starts at a fixed prefix. */
export const rebuildHandlers = (env: IngestBindings) => {
  const authorize = Effect.fn("rebuild.authorize")(function* (
    header: string | undefined
  ): Effect.fn.Return<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError> {
    const secret = O.fromUndefinedOr(env.AGENT_RECORD_REBUILD).pipe(O.filter(Str.isNonEmpty))
    const authorization = O.fromUndefinedOr(header)
    if (O.isNone(secret) || O.isNone(authorization)) return yield* HttpApiError.Unauthorized.make({})
    const expectedHash = yield* io(() => hash(`Bearer ${secret.value}`))
    const expected = new Uint8Array(expectedHash)
    const suppliedHash = yield* io(() => hash(authorization.value))
    const supplied = new DataView(suppliedHash)
    let difference = 0
    for (const [index, byte] of expected.entries()) difference |= byte ^ supplied.getUint8(index)
    if (difference !== 0) return yield* HttpApiError.Unauthorized.make({})
  })
  const bucket = env.EVIDENCE
  return HttpApiBuilder.group(IngestApi, "rebuild", (handlers) =>
    handlers
      .handle("list", ({ query, request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(io(() => bucket.list({ prefix: "evidence/", ...query }))),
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
            io(() => bucket.get(`evidence/${query.person}/${query.machine}/${query.run}/${query.file}`)).pipe(
              Effect.map(O.fromNullOr)
            )
          ),
          Effect.flatMap(
            Effect.fnUntraced(function* (object): Effect.fn.Return<
              Uint8Array,
              HttpApiError.NotFound | HttpApiError.InternalServerError
            > {
              if (O.isNone(object)) return yield* HttpApiError.NotFound.make({})
              const bytes = yield* io(() => object.value.arrayBuffer())
              return new Uint8Array(bytes)
            })
          )
        )
      )
      .handle("current", ({ request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(io(() => bucket.get(pointer)).pipe(Effect.map(O.fromNullOr))),
          Effect.flatMap((object) =>
            O.isNone(object)
              ? Effect.succeed(WitnessGeneration.make({}))
              : io(() => object.value.text()).pipe(Effect.map((generation) => WitnessGeneration.make({ generation })))
          )
        )
      )
      .handle("partition", ({ query, payload, request }) =>
        authorize(request.headers.authorization).pipe(
          Effect.andThen(
            io(() =>
              bucket.put(`witness/${query.generation}/${query.table}/${query.partition}`, payload, {
                onlyIf: { etagDoesNotMatch: "*" }
              })
            )
          ),
          Effect.flatMap((stored) =>
            O.isNone(O.fromNullOr(stored)) ? Effect.fail(HttpApiError.Conflict.make({})) : Effect.void
          )
        )
      )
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
          const object = yield* io(() => bucket.get(pointer)).pipe(Effect.map(O.fromNullOr))
          const previous = O.isNone(object) ? undefined : yield* io(() => object.value.text())
          if (query.previous !== previous) return yield* HttpApiError.Conflict.make({})
          const onlyIf = O.isNone(object) ? { etagDoesNotMatch: "*" } : { etagMatches: object.value.etag }
          const stored = yield* io(() => bucket.put(pointer, query.generation, { onlyIf }))
          if (O.isNone(O.fromNullOr(stored))) return yield* HttpApiError.Conflict.make({})
        })
      )
  )
}
