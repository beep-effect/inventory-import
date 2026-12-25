/**
 * Read stamped Worker keys, from the evidence kept on this disk where it can. Refuse an incomplete inventory before
 * mutation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"

import type { Sha256 } from "@beep/agent-record-model/Common"
import { EvidenceSender, Manifest } from "@beep/agent-record-model/Evidence"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { StoredCapture } from "./Erase.rules.ts"
import { fetchEvidence } from "./KeptEvidence.task.ts"
import { remote } from "./Transfer.task.ts"

/**
 * A copied evidence object paired with its Worker key and the digest of the bytes read.
 *
 * @category models
 */
export interface LocalEvidence {
  readonly key: string
  readonly path: string
  readonly digest: Sha256
}

/**
 * The downloaded evidence inventory and decoded capture manifests used to plan an erase.
 *
 * @category models
 */
export interface EraseSnapshot {
  readonly objects: HashMap.HashMap<string, LocalEvidence>
  readonly captures: ReadonlyArray<StoredCapture>
}

const stopped = (location: string) =>
  RebuildStopped.make({
    reason: `Evidence could not be fully read or decoded at ${location}. No erase started; coverage is incomplete.`
  })

/**
 * Read all pages and verify segment content names before using a manifest to join chunks.
 *
 * @category programs
 */
export const eraseSnapshot = Effect.fn("agents.eraseSnapshot")(function* (input: {
  readonly url: string
  readonly kept: string
}): Effect.fn.Return<
  EraseSnapshot,
  Config.ConfigError | PlatformError.PlatformError | RebuildStopped,
  Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope | HttpClient.HttpClient
> {
  const fs = yield* FileSystem.FileSystem
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const client = (yield* remote({ url: input.url, credential }).pipe(
    Effect.updateService(HttpClient.HttpClient, HttpClient.retryTransient({ times: 3 }))
  )).rebuild
  const { objects: evidence } = yield* fetchEvidence({ client, kept: input.kept, stopped })
  const damaged = A.findFirst(
    evidence,
    ({ file, digest }) => Str.startsWith("segments/")(file) && file !== `segments/${digest}.seg`
  )
  if (O.isSome(damaged)) return yield* stopped(damaged.value.key)
  const captures = yield* Effect.forEach(
    A.filter(evidence, ({ file }) => file === "manifest.json"),
    Effect.fnUntraced(function* ({
      key,
      path,
      person,
      machine,
      run
    }): Effect.fn.Return<StoredCapture, PlatformError.PlatformError | RebuildStopped> {
      const text = yield* fs.readFileString(path)
      const manifest = yield* Manifest.FromJson.decodeEffect(text).pipe(Effect.mapError(() => stopped(key)))
      return { sender: EvidenceSender.make({ person, machine }), run, manifest }
    }),
    { concurrency: 6 }
  )
  const objects = HashMap.fromIterable(A.map(evidence, (object) => [object.key, object] as const))
  for (const capture of captures) {
    const prefix = `evidence/${capture.sender.person}/${capture.sender.machine}/${capture.run}/segments/`
    if (A.some(capture.manifest.segments, (segment) => !HashMap.has(objects, `${prefix}${segment.sha256}.seg`)))
      return yield* stopped(`${prefix} (missing referenced segment)`)
  }
  return { objects, captures }
})
