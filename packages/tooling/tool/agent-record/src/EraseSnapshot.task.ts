/**
 * Read stamped Worker keys into a private temporary directory. Refuse an incomplete inventory before mutation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import type * as HttpClient from "effect/http/HttpClient"

import { GitHubLogin, MachineName, Sha256 } from "@beep/agent-record-model/Common"
import { EvidenceSender, Manifest } from "@beep/agent-record-model/Evidence"
import { EvidenceFile, RunName } from "@beep/agent-record-model/Ingest"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { StoredCapture } from "./Erase.rules.ts"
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
// literal-case: Existing evidence bucket keys start with the lowercase evidence namespace.
const location = S.Tuple([S.Literal("evidence"), GitHubLogin, MachineName, RunName, EvidenceFile]).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/**
 * Read all pages and verify segment content names before using a manifest to join chunks.
 *
 * @category programs
 */
export const eraseSnapshot = Effect.fn("agents.eraseSnapshot")(function* (
  url: string
): Effect.fn.Return<
  EraseSnapshot,
  Config.ConfigError | PlatformError.PlatformError | RebuildStopped,
  Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope | HttpClient.HttpClient
> {
  const hasher = yield* Digest.Digest
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const client = (yield* remote({ url, credential })).rebuild
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped()
  const keys = Stream.paginate(O.none<string>(), (cursor) =>
    client.list({ query: O.match(cursor, { onNone: () => ({}), onSome: (cursor) => ({ cursor }) }) }).pipe(
      Effect.mapBoth({
        onFailure: () => stopped("the evidence listing"),
        onSuccess: (page) => [page.keys, O.map(O.fromUndefinedOr(page.cursor), O.some)]
      })
    )
  )
  const downloaded = Stream.mapEffect(
    keys,
    Effect.fnUntraced(function* (
      key: string
    ): Effect.fn.Return<
      { readonly evidence: LocalEvidence; readonly capture: O.Option<StoredCapture> },
      PlatformError.PlatformError | RebuildStopped
    > {
      const [prefix, personPart, machinePart, runPart, ...rest] = Str.split(key, "/")
      const [, person, machine, run, file] = yield* location
        .decodeUnknownEffect([prefix, personPart, machinePart, runPart, A.join(rest, "/")])
        .pipe(Effect.mapError(() => stopped("an unrecognized evidence key")))
      const bytes = yield* client
        .read({ query: { person, machine, run, file } })
        .pipe(Effect.mapError(() => stopped(key)))
      const hex = yield* hasher.digestHex(Digest.sha256, bytes)
      const digest = Sha256.make(hex)
      if (Str.startsWith(file, "segments/") && file !== `segments/${digest}.seg`) return yield* stopped(key)
      const stored = path.join(directory, digest)
      yield* fs.writeFile(stored, bytes)
      const evidence: LocalEvidence = { key, path: stored, digest }
      if (file !== "manifest.json") return { evidence, capture: O.none<StoredCapture>() }
      const manifest = yield* Manifest.FromJson.decodeEffect(new TextDecoder().decode(bytes)).pipe(
        Effect.mapError(() => stopped(key))
      )
      return {
        evidence,
        capture: O.some<StoredCapture>({ sender: EvidenceSender.make({ person, machine }), run, manifest })
      }
    }),
    { concurrency: 1 }
  )
  // Put a capture on the list in constant time, then restore download order once.
  interface CaptureNode {
    readonly value: StoredCapture
    readonly previous: O.Option<CaptureNode>
  }
  const { objects, newest } = yield* Stream.runFold(
    downloaded,
    () => ({ objects: HashMap.empty<string, LocalEvidence>(), newest: O.none<CaptureNode>() }),
    ({ objects, newest }, { evidence, capture }) => ({
      objects: HashMap.set(objects, evidence.key, evidence),
      newest: O.match(capture, {
        onNone: () => newest,
        onSome: (value) => O.some({ value, previous: newest })
      })
    })
  )
  const captures = A.reverse(
    Iterable.unfold(
      newest,
      O.map(({ value, previous }) => [value, previous] as const)
    )
  )
  for (const capture of captures) {
    const prefix = `evidence/${capture.sender.person}/${capture.sender.machine}/${capture.run}/segments/`
    if (A.some(capture.manifest.segments, (segment) => !HashMap.has(objects, `${prefix}${segment.sha256}.seg`)))
      return yield* stopped(`${prefix} (missing referenced segment)`)
  }
  return { objects, captures }
})
