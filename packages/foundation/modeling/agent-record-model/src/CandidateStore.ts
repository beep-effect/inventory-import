/**
 * The port that keeps the agent loop's replay candidates on its own prefix of the private bucket: a candidate put once
 * under its key and never overwritten, read back, and listed by repository. Which bucket holds them is the
 * implementation's; the model names none, and gives an in-memory store for tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CandidateStoreFailed } from "./AgentRecord.errors.ts"
import type { RepositoryName } from "./Common.schema.ts"
import type { ObjectKey } from "./Evidence.schema.ts"
import { ReplayCandidate, candidateKey, candidatePrefix } from "./ReplayCandidate.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a put of a replay candidate did
 *
 * **Details**
 *
 * It wrote the candidate, found one already stored under its key and left it as it was, or kept nothing because an
 * erase removed the candidate's session or one of its segments.
 *
 * @category models
 */
export const PutResult = LiteralKit(["Written", "AlreadyStored", "Erased"]).pipe(
  $I.annotate("PutResult", { description: "What a put of a replay candidate did" })
)
export type PutResult = typeof PutResult.Type
export declare namespace PutResult {
  /**
   * What a put did, as stored.
   *
   * @category models
   */
  export type Encoded = PutResult
}

/**
 * What the store of replay candidates does.
 *
 * @category services
 */
export interface CandidateStoreShape {
  /** Keeps a candidate under its key; a key that already holds one is left as it was, and the put says so. */
  readonly put: (candidate: ReplayCandidate) => Effect.Effect<PutResult, CandidateStoreFailed>
  /** The candidate kept under a key, if one is. */
  readonly get: (key: ObjectKey) => Effect.Effect<O.Option<ReplayCandidate>, CandidateStoreFailed>
  /** The keys of one repository's candidates, in order. */
  readonly keys: (repository: RepositoryName) => Effect.Effect<ReadonlyArray<ObjectKey>, CandidateStoreFailed>
}

/**
 * The store of the agent loop's replay candidates.
 *
 * @category services
 */
export class CandidateStore extends Context.Service<CandidateStore, CandidateStoreShape>()($I.id("CandidateStore")) {}

const CandidateJson = S.fromJsonString(ReplayCandidate).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

/**
 * A store kept in memory for the length of one run, each candidate held as the JSON text a bucket would hold: the
 * store the tests give, in place of the bucket.
 *
 * @category layers
 */
export const layerMemory: Layer.Layer<CandidateStore> = Layer.sync(CandidateStore, () => {
  const objects = MutableHashMap.empty<ObjectKey, string>()
  const failed = (key: string) => (error: S.SchemaError) => CandidateStoreFailed.make({ key, reason: error.message })
  const put: CandidateStoreShape["put"] = Effect.fnUntraced(function* (candidate): Effect.fn.Return<
    PutResult,
    CandidateStoreFailed
  > {
    const key = candidateKey(candidate)
    if (MutableHashMap.has(objects, key)) return PutResult.Enum.AlreadyStored
    const text = yield* CandidateJson.encodeEffect(candidate).pipe(Effect.mapError(failed(key)))
    MutableHashMap.set(objects, key, text)
    return PutResult.Enum.Written
  })
  const get: CandidateStoreShape["get"] = (key) =>
    O.match(MutableHashMap.get(objects, key), {
      onNone: () => Effect.succeedNone,
      onSome: (text) => CandidateJson.decodeEffect(text).pipe(Effect.asSome, Effect.mapError(failed(key)))
    })
  const keys: CandidateStoreShape["keys"] = (repository) =>
    Effect.sync(() =>
      objects.pipe(
        MutableHashMap.keys,
        A.fromIterable,
        A.filter(Str.startsWith(candidatePrefix(repository))),
        A.sort(Order.String)
      )
    )
  return CandidateStore.of({ put, get, keys })
})
