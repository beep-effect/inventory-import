/**
 * An erase by fingerprint finds a secret the redactor missed inside compressed segments, also where an earlier
 * redaction made the kept bytes shorter than the range they were read from, where one range was stored twice under two
 * hashes, and where a retry read a range again with more in it or with other redactions. It goes on past a hole and
 * never joins its two sides. It plans nothing when a segment cannot be opened or two ranges cross. Every byte here is
 * invented.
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
import type { EraseEdit } from "@beep/agent-record-model/EraseApi"
import type { Cursor } from "@beep/agent-record-model/Evidence"
import { EvidenceSender, Manifest, Segment } from "@beep/agent-record-model/Evidence"
import { RunName } from "@beep/agent-record-model/Ingest"
import { RebuildStopped } from "@beep/agent-record/AgentRecordTool"

import type { EraseSnapshot, LocalEvidence } from "../src/EraseSnapshot.task.ts"
import { fingerprintOf } from "../src/Fingerprint.task.ts"
import { fingerprintEdits, incomplete } from "../src/FingerprintErase.task.ts"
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
const target = fingerprintOf(bytesOf(secret))

/** A piece of one file: which part it is, what was kept of it, and what is stored for it. */
interface Piece {
  readonly file: string
  readonly repository?: string
  readonly cursor: Cursor.Encoded
  readonly kept: Uint8Array
  readonly stored: Uint8Array
}
const bytesFrom = (input: { readonly from: number; readonly to: number }) => ({ kind: "Bytes", ...input }) as const
const packed = (kept: Uint8Array) => ({ kept, stored: packSegment(kept) })
const plain = (kept: Uint8Array) => ({ kept, stored: kept })
const rootOf = (run: number) => `evidence/sample/fixture/2031-01-01T00-00-00-000Z-00000${run}`

const editedKeys = (edits: ReadonlyArray<EraseEdit>) =>
  A.sort(
    A.map(edits, (edit) => edit.key),
    Str.Order
  )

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
              repository: piece.repository ?? "sample/repo",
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
      const { edits } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(
        editedKeys(edits),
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
      const { edits } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(
        editedKeys(edits),
        A.sort([`${rootOf(1)}/manifest.json`, `${rootOf(2)}/manifest.json`, ...A.flatten(keys)], Str.Order)
      )
    })
  )

  it.effect(
    "searches both texts of one range, when the redactor hid the secret in only one of them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const fingerprint = yield* target
      const clear = packed(bytesOf(`first ${secret}\n`))
      const hidden = packed(bytesOf("first [redacted:Token]\n"))
      const grown = packed(bytesOf("first [redacted:Token]\nsecond\n"))
      const longer = bytesFrom({ from: 0, to: 500 })
      const cases = [
        {
          readings: [
            { cursor: leftRange, ...clear },
            { cursor: leftRange, ...hidden }
          ],
          held: 0
        },
        {
          readings: [
            { cursor: leftRange, ...hidden },
            { cursor: leftRange, ...clear }
          ],
          held: 1
        },
        {
          readings: [
            { cursor: leftRange, ...clear },
            { cursor: longer, ...grown }
          ],
          held: 0
        }
      ]
      for (const { readings, held } of cases) {
        const { snapshot, keys } = yield* snapshotOf(
          A.map(readings, (reading) => A.of({ file: "one.jsonl", ...reading }))
        )
        const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
        deepStrictEqual(
          editedKeys(edits),
          A.sort([`${rootOf(held + 1)}/manifest.json`, ...(keys[held] ?? [])], Str.Order)
        )
        deepStrictEqual(gaps, [])
      }
    })
  )

  it.effect(
    "finds a secret that goes on from either of two disagreeing readings into the next range, and spares the other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const fingerprint = yield* target
      const other = bytesOf("another text that ends here\n")
      for (const [first, second, held] of [
        [left, other, 1],
        [other, left, 2]
      ] as const) {
        const { snapshot, keys } = yield* snapshotOf([
          [{ file: "one.jsonl", cursor: leftRange, ...packed(first) }],
          [{ file: "one.jsonl", cursor: leftRange, ...packed(second) }],
          [{ file: "one.jsonl", cursor: rightRange, ...packed(right) }]
        ])
        const { edits } = yield* fingerprintEdits({ snapshot, target: fingerprint })
        deepStrictEqual(
          editedKeys(edits),
          A.sort(
            [
              `${rootOf(held)}/manifest.json`,
              `${rootOf(3)}/manifest.json`,
              ...(keys[held - 1] ?? []),
              ...(keys[2] ?? [])
            ],
            Str.Order
          )
        )
      }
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
      assertFailure(refused, incomplete(keys[0]?.[0] ?? "missing"))
    })
  )

  it.effect(
    "goes on past a hole, names its file, and does not join the text on its two sides",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const whole = bytesOf(`later ${secret}\n`)
      const { snapshot, keys } = yield* snapshotOf([
        [{ file: "one.jsonl", cursor: leftRange, ...packed(left) }],
        [{ file: "one.jsonl", cursor: bytesFrom({ from: 500, to: 500 + right.length }), ...packed(right) }],
        [
          {
            file: "one.jsonl",
            cursor: bytesFrom({ from: 500 + right.length, to: 500 + right.length + whole.length }),
            ...packed(whole)
          }
        ]
      ])
      const fingerprint = yield* target
      const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(editedKeys(edits), A.sort([`${rootOf(3)}/manifest.json`, ...(keys[2] ?? [])], Str.Order))
      deepStrictEqual(gaps, ["sample/fixture one.jsonl"])
    })
  )

  it.effect(
    "finds a secret in a file whose beginning is not stored, and names that hole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const { snapshot, keys } = yield* snapshotOf([
        [
          { file: "one.jsonl", cursor: bytesFrom({ from: 100, to: 400 }), ...packed(left) },
          { file: "one.jsonl", cursor: rightRange, ...packed(right) }
        ]
      ])
      const fingerprint = yield* target
      const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(editedKeys(edits), A.sort([`${rootOf(1)}/manifest.json`, ...A.flatten(keys)], Str.Order))
      deepStrictEqual(gaps, ["sample/fixture one.jsonl"])
    })
  )

  it.effect(
    "reads a file as one text when its enrollment was given another name between two runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const { snapshot, keys } = yield* snapshotOf([
        [{ file: "one.jsonl", cursor: leftRange, ...packed(left) }],
        [{ file: "one.jsonl", repository: "sample/renamed", cursor: rightRange, ...packed(right) }]
      ])
      const fingerprint = yield* target
      const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(
        editedKeys(edits),
        A.sort([`${rootOf(1)}/manifest.json`, `${rootOf(2)}/manifest.json`, ...A.flatten(keys)], Str.Order)
      )
      deepStrictEqual(gaps, [])
    })
  )

  it.effect(
    "erases both readings of a range read again with more in it, when the secret crosses the end of the shorter",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const grown = bytesOf("token [redacted:JWT] then invented-☃-secret and the rest\n")
      const shorter = { file: "one.jsonl", cursor: leftRange, ...packed(left) }
      const longer = { file: "one.jsonl", cursor: bytesFrom({ from: 0, to: 400 + right.length }), ...packed(grown) }
      const fingerprint = yield* target
      for (const [first, second] of [
        [shorter, longer],
        [longer, shorter]
      ] as const) {
        const { snapshot, keys } = yield* snapshotOf([[first], [second]])
        const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
        deepStrictEqual(
          editedKeys(edits),
          A.sort([`${rootOf(1)}/manifest.json`, `${rootOf(2)}/manifest.json`, ...A.flatten(keys)], Str.Order)
        )
        deepStrictEqual(gaps, [])
      }
    })
  )

  it.effect(
    "finds a secret that goes on from the reading with less text, where another ends at the same offset with more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const next = bytesOf("☃-secret\n")
      const { snapshot, keys } = yield* snapshotOf([
        [{ file: "one.jsonl", cursor: leftRange, ...packed(bytesOf("token invented-")) }],
        [{ file: "one.jsonl", cursor: leftRange, ...packed(bytesOf("token invented-[redacted:Token]")) }],
        [{ file: "one.jsonl", cursor: bytesFrom({ from: 400, to: 400 + next.length }), ...packed(next) }]
      ])
      const fingerprint = yield* target
      const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      const [spelled, , ending] = keys
      deepStrictEqual(
        editedKeys(edits),
        A.sort(
          [`${rootOf(1)}/manifest.json`, `${rootOf(3)}/manifest.json`, ...(spelled ?? []), ...(ending ?? [])],
          Str.Order
        )
      )
      deepStrictEqual(gaps, [])
    })
  )

  it.effect(
    "reads three nested readings once and goes on with the next range, keeping the readings the secret is not in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails | RebuildStopped, Needs> {
      const readings = ["first\n", "first\nsecond\n", "first\nsecond\nthird invented-"]
      const next = bytesOf("☃-secret\n")
      const end = bytesOf("first\nsecond\nthird invented-").length
      const piece = (text: string): Piece => {
        const kept = bytesOf(text)
        return { file: "one.jsonl", cursor: bytesFrom({ from: 0, to: kept.length }), ...packed(kept) }
      }
      const { snapshot, keys } = yield* snapshotOf([
        ...A.map(readings, (text) => A.of(piece(text))),
        [{ file: "one.jsonl", cursor: bytesFrom({ from: end, to: end + next.length }), ...packed(next) }]
      ])
      const fingerprint = yield* target
      const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
      deepStrictEqual(
        editedKeys(edits),
        A.sort([`${rootOf(3)}/manifest.json`, `${rootOf(4)}/manifest.json`, ...A.flatten(A.drop(keys, 2))], Str.Order)
      )
      deepStrictEqual(gaps, [])
    })
  )

  it.effect(
    "plans nothing when two ranges overlap from different places",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fingerprint = yield* target
      const other = packed(bytesOf(Str.repeat("another text\n", 10)))
      const cross = yield* snapshotOf([
        [{ file: "one.jsonl", cursor: leftRange, ...packed(left) }],
        [{ file: "one.jsonl", cursor: bytesFrom({ from: 200, to: 600 }), ...other }]
      ])
      const overlap = yield* fingerprintEdits({ snapshot: cross.snapshot, target: fingerprint }).pipe(Effect.result)
      assertFailure(
        overlap,
        RebuildStopped.make({
          reason:
            "Two captured ranges of one file overlap in a way a retry does not explain, at " +
            `${cross.keys[1]?.[0] ?? "missing"}. Erase that session instead. No erase started.`
        })
      )
    })
  )

  it.effect(
    "plans nothing while a stored segment has no manifest, and says how to go on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { snapshot, keys } = yield* snapshotOf([[{ file: "one.jsonl", cursor: leftRange, ...packed(left) }]])
      const described = `${rootOf(1)}/manifest.json`
      const objects = snapshot.objects.pipe(HashMap.remove(described))
      const fingerprint = yield* target
      const refused = yield* fingerprintEdits({ snapshot: { objects, captures: [] }, target: fingerprint }).pipe(
        Effect.result
      )
      assertFailure(
        refused,
        RebuildStopped.make({
          reason:
            `A stored segment has no manifest at ${keys[0]?.[0] ?? "missing"}. A run may still be on its way: run ` +
            "`agents send` on that machine, then rerun this. No erase started."
        })
      )
    })
  )
})
