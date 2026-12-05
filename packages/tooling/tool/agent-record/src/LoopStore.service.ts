/**
 * The store of replay candidates on the private bucket, reached through the ingest Worker's loop group with the loop's
 * own credential. The one thing not to break: the loop's credential is the only one this store sends, so the loop can
 * reach nothing outside its own prefix.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Redacted from "effect/Redacted"
import type * as HttpClient from "effect/http/HttpClient"

import { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import type { CandidateStoreShape } from "@beep/agent-record-model/CandidateStore"
import { CandidateStore } from "@beep/agent-record-model/CandidateStore"
import { candidateKey, candidatePrefix } from "@beep/agent-record-model/ReplayCandidate"

import { remote } from "./Transfer.task.ts"

const refused = (key: string) => () =>
  CandidateStoreFailed.make({
    key,
    reason: "The Worker did not accept the loop's request. Check AGENT_LOOP and retry."
  })

/**
 * The candidate store behind the Worker at `url`, authenticated with the loop's credential.
 *
 * @category constructors
 */
export const workerStore = Effect.fn("loop.workerStore")(function* (input: {
  readonly url: string
  readonly credential: Redacted.Redacted<string>
}): Effect.fn.Return<CandidateStoreShape, never, HttpClient.HttpClient> {
  const client = (yield* remote(input)).loop
  const put: CandidateStoreShape["put"] = (candidate) =>
    client.put({ payload: candidate }).pipe(Effect.mapError(refused(candidateKey(candidate))))
  const get: CandidateStoreShape["get"] = (key) =>
    client.get({ query: { key } }).pipe(
      Effect.asSome,
      Effect.catchTag("NotFound", () => Effect.succeedNone),
      Effect.mapError(refused(key))
    )
  const keys: CandidateStoreShape["keys"] = (repository) =>
    client.keys({ query: { repository } }).pipe(Effect.mapError(refused(candidatePrefix(repository))))
  return CandidateStore.of({ put, get, keys })
})
