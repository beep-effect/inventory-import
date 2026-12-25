/**
 * An erase by fingerprint finds a secret the redactor missed inside compressed segments, also where an earlier
 * redaction made the kept bytes shorter than the range they were read from; and it plans nothing when a segment cannot
 * be opened. Every byte here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { Sha256 } from "@beep/agent-record-model/Common"
import { EvidenceSender, Manifest, Segment } from "@beep/agent-record-model/Evidence"
import { RunName } from "@beep/agent-record-model/Ingest"
import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"

import type { EraseSnapshot, LocalEvidence } from "../src/EraseSnapshot.task.ts"
import { fingerprintEdits } from "../src/FingerprintErase.task.ts"
import { packSegment } from "../src/SegmentBytes.rules.ts"

const secret = "invented-☃-secret"
const run = "2031-01-01T00-00-00-000Z-000001"
const root = `evidence/sample/fixture/${run}`
const bytesOf = (text: string) => new TextEncoder().encode(text)
const hashOf = Effect.fnUntraced(function* (bytes: Uint8Array): Effect.fn.Return<Sha256, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  return Sha256.make(yield* digest.digestHex(Digest.sha256, bytes))
})

/** A piece of one file: what was kept of it, the range it was read from, and what is stored for it. */
interface Piece {
  readonly file: string
  readonly from: number
  readonly to: number
  readonly kept: Uint8Array
  readonly stored: Uint8Array
}

/** The pieces as one capture of one sender, on disk and in the inventory an erase plans from. */
const snapshotOf = Effect.fnUntraced(function* (
  pieces: A.NonEmptyReadonlyArray<Piece>
): Effect.fn.Return<
  { readonly snapshot: EraseSnapshot; readonly keys: ReadonlyArray<string> },
  PlatformError.PlatformError | S.SchemaError,
  Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped()
  const place = Effect.fnUntraced(function* (
    key: string,
    bytes: Uint8Array
  ): Effect.fn.Return<LocalEvidence, PlatformError.PlatformError, Digest.Digest> {
    const digest = yield* hashOf(bytes)
    const at = path.join(directory, digest)
    yield* fs.writeFile(at, bytes)
    return { key, path: at, digest }
  })
  const segments = yield* Effect.forEach(
    pieces,
    Effect.fnUntraced(function* ({
      file,
      from,
      to,
      kept,
      stored
    }): Effect.fn.Return<Segment, S.SchemaError, Digest.Digest> {
      return yield* Segment.decodeEffect({
        source: {
          harness: "ClaudeCode",
          repository: "sample/repo",
          root: "/invented",
          capture: { kind: "AppendOnly" }
        },
        writer: { person: "sample", machine: "fixture", account: { kind: "Unknown" } },
        file,
        sha256: yield* hashOf(stored),
        cursor: { kind: "Bytes", from, to },
        size: kept.length,
        capturedAt: "2031-01-01T00:00:00Z"
      })
    }),
    { concurrency: 1 }
  )
  const first = A.headNonEmpty(segments)
  const manifest = Manifest.make({ writer: first.writer, createdAt: first.capturedAt, segments, redactions: [] })
  const stored = yield* Effect.forEach(
    A.zip(pieces, segments),
    ([piece, segment]) => place(`${root}/segments/${segment.sha256}.seg`, piece.stored),
    { concurrency: 1 }
  )
  const described = yield* Manifest.FromJson.encodeEffect(manifest).pipe(
    Effect.flatMap((text) => place(`${root}/manifest.json`, bytesOf(text)))
  )
  const sender = yield* EvidenceSender.decodeEffect({ person: "sample", machine: "fixture" })
  return {
    snapshot: {
      objects: HashMap.fromIterable(A.map([described, ...stored], (object) => [object.key, object] as const)),
      captures: [{ sender, run: RunName.make(run), manifest }]
    },
    keys: A.map(stored, (object) => object.key)
  }
})

const target = hashOf(bytesOf(secret)).pipe(
  Effect.map((fingerprint) => ({ fingerprint, byteLength: bytesOf(secret).length }))
)
const packed = (kept: Uint8Array) => ({ kept, stored: packSegment(kept) })

layer(NodeServices.layer)("an erase by fingerprint over compressed segments", (it) => {
  it.effect(
    "finds a secret split across two segments, the first shortened by a redaction, and keeps the file it is not in",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | RebuildStopped | S.SchemaError,
      Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const left = bytesOf("token [redacted:JWT] then invented-")
      const right = bytesOf("☃-secret and the rest\n")
      const { snapshot, keys } = yield* snapshotOf([
        // The file held 400 bytes here; the redactor kept far fewer.
        { file: "one.jsonl", from: 0, to: 400, ...packed(left) },
        { file: "one.jsonl", from: 400, to: 400 + right.length, ...packed(right) },
        { file: "two.jsonl", from: 0, to: 14, ...packed(bytesOf("nothing in it\n")) }
      ])
      const edits = yield* fingerprintEdits({ snapshot, target: yield* target })
      deepStrictEqual(
        A.sort(
          A.map(edits, (edit) => edit.key),
          Str.Order
        ),
        A.sort([`${root}/manifest.json`, ...A.take(keys, 2)], Str.Order)
      )
      deepStrictEqual(
        A.flatMap(edits, (edit) => A.map(edit.retained?.segments ?? [], (segment) => segment.file)),
        ["two.jsonl"]
      )
    })
  )

  it.effect(
    "plans nothing when a segment's frame is damaged",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const kept = bytesOf(`before ${secret} after\n`)
      const stored = packSegment(kept)
      const { snapshot } = yield* snapshotOf([
        { file: "one.jsonl", from: 0, to: kept.length, kept, stored: stored.subarray(0, stored.length - 4) }
      ])
      const refused = yield* fingerprintEdits({ snapshot, target: yield* target }).pipe(Effect.result)
      assertTrue(Result.isFailure(refused))
      strictEqual(refused.failure._tag, "RebuildStopped")
    })
  )
})
