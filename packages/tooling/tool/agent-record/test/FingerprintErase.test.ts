/**
 * An erase by fingerprint finds a secret the redactor missed inside compressed segments, also where an earlier
 * redaction made the kept bytes shorter than the range they were read from, and where one range was stored twice under
 * two hashes. It plans nothing when a segment cannot be opened. Every byte here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { Sha256 } from "@beep/agent-record-model/Common"
import type { Cursor } from "@beep/agent-record-model/Evidence"
import { EvidenceSender, Manifest, Segment } from "@beep/agent-record-model/Evidence"
import { RunName } from "@beep/agent-record-model/Ingest"
import { RebuildStopped } from "@beep/agent-record/AgentRecordTool"

import type { EraseSnapshot, LocalEvidence } from "../src/EraseSnapshot.task.ts"
import { fingerprintEdits } from "../src/FingerprintErase.task.ts"
import { packSegment } from "../src/SegmentBytes.rules.ts"

type Fails = PlatformError.PlatformError | S.SchemaError
type Needs = Digest.Digest | FileSystem.FileSystem | Path.Path | Scope.Scope

const secret = "invented-☃-secret"
const bytesOf = (text: string) => new TextEncoder().encode(text)
const hashOf = Effect.fnUntraced(function* (bytes: Uint8Array): Effect.fn.Return<Sha256, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const hex = yield* digest.digestHex(Digest.sha256, bytes)
  return Sha256.make(hex)
})
const target = hashOf(bytesOf(secret)).pipe(
  Effect.map((fingerprint) => ({ fingerprint, byteLength: bytesOf(secret).length }))
)

/** A piece of one file: which part it is, what was kept of it, and what is stored for it. */
interface Piece {
  readonly file: string
  readonly cursor: Cursor.Encoded
  readonly kept: Uint8Array
  readonly stored: Uint8Array
}
const bytesFrom = (input: { readonly from: number; readonly to: number }) => ({ kind: "Bytes", ...input }) as const
const packed = (kept: Uint8Array) => ({ kept, stored: packSegment(kept) })
const plain = (kept: Uint8Array) => ({ kept, stored: kept })
const rootOf = (run: number) => `evidence/sample/fixture/2031-01-01T00-00-00-000Z-00000${run}`

/** The runs of one sender, on disk and in the inventory an erase plans from, with the key of every segment. */
const snapshotOf = Effect.fnUntraced(function* (
  runs: ReadonlyArray<A.NonEmptyReadonlyArray<Piece>>
): Effect.fn.Return<
  { readonly snapshot: EraseSnapshot; readonly keys: ReadonlyArray<ReadonlyArray<string>> },
  Fails,
  Needs
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped()
  const sender = yield* EvidenceSender.decodeEffect({ person: "sample", machine: "fixture" })
  const place = Effect.fnUntraced(function* (object: {
    readonly key: string
    readonly bytes: Uint8Array
  }): Effect.fn.Return<LocalEvidence, PlatformError.PlatformError, Digest.Digest> {
    const digest = yield* hashOf(object.bytes)
    const at = path.join(directory, digest)
    yield* fs.writeFile(at, object.bytes)
    return { key: object.key, path: at, digest }
  })
  const captured = yield* Effect.forEach(
    runs,
    Effect.fnUntraced(function* (pieces, index): Effect.fn.Return<
      { readonly manifest: Manifest; readonly described: LocalEvidence; readonly stored: ReadonlyArray<LocalEvidence> },
      Fails,
      Digest.Digest
    > {
      const root = rootOf(index + 1)
      const segments = yield* Effect.forEach(
        pieces,
        Effect.fnUntraced(function* (piece): Effect.fn.Return<Segment, S.SchemaError, Digest.Digest> {
          const sha256 = yield* hashOf(piece.stored)
          return yield* Segment.decodeEffect({
            source: {
              harness: "ClaudeCode",
              repository: "sample/repo",
              root: "/invented",
              capture: { kind: "AppendOnly" }
            },
            writer: { person: "sample", machine: "fixture", account: { kind: "Unknown" } },
            file: piece.file,
            sha256,
            cursor: piece.cursor,
            size: piece.kept.length,
            capturedAt: "2031-01-01T00:00:00Z"
          })
        }),
        { concurrency: 1 }
      )
      const first = A.headNonEmpty(segments)
      const manifest = Manifest.make({ writer: first.writer, createdAt: first.capturedAt, segments, redactions: [] })
      const text = yield* Manifest.FromJson.encodeEffect(manifest)
      const described = yield* place({ key: `${root}/manifest.json`, bytes: bytesOf(text) })
      const stored = yield* Effect.forEach(
        A.zip(pieces, segments),
        ([piece, segment]) => place({ key: `${root}/segments/${segment.sha256}.seg`, bytes: piece.stored }),
        { concurrency: 1 }
      )
      return { manifest, described, stored }
    }),
    { concurrency: 1 }
  )
  return {
    snapshot: {
      objects: HashMap.fromIterable(
        A.flatMap(captured, ({ described, stored }) =>
          A.map([described, ...stored], (object) => [object.key, object] as const)
        )
      ),
      captures: A.map(captured, ({ manifest }, index) => ({
        sender,
        run: RunName.make(`2031-01-01T00-00-00-000Z-00000${index + 1}`),
        manifest
      }))
    },
    keys: A.map(captured, ({ stored }) => A.map(stored, (object) => object.key))
  }
})
const refusal = (key: string) =>
  RebuildStopped.make({
    reason: `A capture range is missing or ambiguous at ${key}. Its boundary could not be scanned. No erase started.`
  })

const services = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)
layer(services)("an erase by fingerprint over compressed segments", (it) => {
  const left = bytesOf("token [redacted:JWT] then invented-")
  const right = bytesOf("☃-secret and the rest\n")
  // The file held 400 bytes here; the redactor kept far fewer.
  const leftRange = bytesFrom({ from: 0, to: 400 })
  const rightRange = bytesFrom({ from: 400, to: 400 + right.length })

  it.effect(
    "finds a secret split across two segments, the first shortened by a redaction, and keeps the file it is not in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const { snapshot, keys } = yield* snapshotOf([
        [
          { file: "one.jsonl", cursor: leftRange, ...packed(left) },
          { file: "one.jsonl", cursor: rightRange, ...packed(right) },
          { file: "two.jsonl", cursor: bytesFrom({ from: 0, to: 14 }), ...packed(bytesOf("nothing in it\n")) }
        ]
      ])
      const fingerprint = yield* target
      const edits = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(
        A.sort(
          A.map(edits, (edit) => edit.key),
          Str.Order
        ),
        A.sort([`${rootOf(1)}/manifest.json`, ...A.take(A.flatten(keys), 2)], Str.Order)
      )
      deepStrictEqual(
        A.flatMap(edits, (edit) => A.map(edit.retained?.segments ?? [], (segment) => segment.file)),
        ["two.jsonl"]
      )
    })
  )

  it.effect(
    "erases both copies of a range stored plain in one run and compressed in the next",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const { snapshot, keys } = yield* snapshotOf([
        [{ file: "one.jsonl", cursor: leftRange, ...plain(left) }],
        [
          { file: "one.jsonl", cursor: leftRange, ...packed(left) },
          { file: "one.jsonl", cursor: rightRange, ...packed(right) }
        ]
      ])
      const fingerprint = yield* target
      const edits = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(
        A.sort(
          A.map(edits, (edit) => edit.key),
          Str.Order
        ),
        A.sort([`${rootOf(1)}/manifest.json`, `${rootOf(2)}/manifest.json`, ...A.flatten(keys)], Str.Order)
      )
    })
  )

  it.effect(
    "refuses two different texts for one range, and names the second",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { snapshot, keys } = yield* snapshotOf([
        [{ file: "one.jsonl", cursor: leftRange, ...packed(left) }],
        [{ file: "one.jsonl", cursor: leftRange, ...packed(bytesOf("another text\n")) }]
      ])
      const fingerprint = yield* target
      const refused = yield* fingerprintEdits({ snapshot, target: fingerprint }).pipe(Effect.result)
      assertFailure(refused, refusal(keys[1]?.[0] ?? "missing"))
    })
  )

  it.effect(
    "plans nothing when a file captured whole is damaged, where no range could tell",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { kept, stored } = packed(bytesOf(Str.repeat(`before ${secret} after\n`, 100)))
      const { snapshot, keys } = yield* snapshotOf([
        [{ file: "state.json", cursor: { kind: "Whole" }, kept, stored: stored.subarray(0, stored.length - 8) }]
      ])
      const fingerprint = yield* target
      const refused = yield* fingerprintEdits({ snapshot, target: fingerprint }).pipe(Effect.result)
      assertFailure(refused, refusal(keys[0]?.[0] ?? "missing"))
    })
  )
})
