/**
 * Invented Claude Code evidence, stored as a run of a capturing machine leaves it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { MachineName, Sha256, Writer } from "@beep/agent-record-model/Common"
import { Manifest, Segment } from "@beep/agent-record-model/Evidence"

const writer = { person: "invented", machine: "sample", account: { kind: "Unknown" } } as const

/** One invented range of a Claude Code file, as a capture would name it. */
export const part = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly text: string
  readonly from: number
  readonly to?: number
  readonly capturedAt?: string
}): Effect.fn.Return<{ readonly segment: Segment; readonly bytes: Uint8Array }, S.SchemaError, Digest.Digest> {
  const digest = yield* Digest.Digest
  const bytes = new TextEncoder().encode(input.text)
  const sha256 = yield* digest.digestHex(Digest.sha256, bytes)
  const segment = yield* Segment.decodeEffect({
    source: {
      harness: "ClaudeCode",
      repository: "invented/widgets",
      root: "/sample",
      capture: { kind: "AppendOnly" }
    },
    writer,
    file: input.file,
    cursor: { kind: "Bytes", from: input.from, to: input.to ?? input.from + bytes.length },
    sha256,
    size: bytes.length,
    capturedAt: input.capturedAt ?? "2031-01-03T00:00:00Z"
  })
  return { segment, bytes }
})
/** Leave one range in the outbox as a run of this machine would. */
export const store = Effect.fnUntraced(function* (input: {
  readonly data: string
  readonly run: string
  readonly machine: string
  readonly segment: Segment
  readonly stored: Uint8Array
}): Effect.fn.Return<
  void,
  S.SchemaError | PlatformError.PlatformError,
  Digest.Digest | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const digest = yield* Digest.Digest
  const { segment, stored } = input
  const folder = path.join(input.data, "outbox", input.run)
  const hex = yield* digest.digestHex(Digest.sha256, stored)
  const owner = Writer.make(Struct.assign(segment.writer, { machine: MachineName.make(input.machine) }))
  const manifest = yield* Manifest.FromJson.encodeEffect(
    Manifest.make({
      writer: owner,
      createdAt: segment.capturedAt,
      segments: [Segment.make(Struct.assign(segment, { writer: owner, sha256: Sha256.make(hex) }))],
      redactions: []
    })
  )
  yield* fs.makeDirectory(path.join(folder, "segments"), { recursive: true })
  yield* fs.writeFile(path.join(folder, "segments", `${hex}.seg`), stored)
  yield* fs.writeFileString(path.join(folder, "manifest.json"), manifest)
})
