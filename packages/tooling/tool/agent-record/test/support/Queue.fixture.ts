/**
 * An outbox of invented runs, and a stand-in for the Worker that notes the name of every file it takes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { StoredHarness } from "@beep/agent-record-model/Common"
import type { CaptureMethod, Coverage, Receipt, Segment } from "@beep/agent-record-model/Evidence"
import { UnknownValue } from "@beep/schema/Wire"

import { packSegment } from "../../src/SegmentBytes.rules.ts"

type Fails = PlatformError.PlatformError | S.SchemaError
type Needs = Digest.Digest | FileSystem.FileSystem | Path.Path

const writer = { person: "example", machine: "one", account: { kind: "Unknown" } } as const
const at = "2031-01-03T00:00:00.000Z"

/** What a run found at one source: the files it kept, or the reason why it could not read the source. */
interface Found {
  readonly root: string
  readonly harness?: StoredHarness.Encoded
  /** The table of a database that holds several sources. Without one the source is a folder of files. */
  readonly table?: string
  readonly files?: ReadonlyArray<string>
  readonly reason?: string
}

const captureOf = (table: string | undefined): CaptureMethod.Encoded =>
  table === undefined ? { kind: "AppendOnly" } : { kind: "SqliteChanges", table, column: "changed" }

/** The name of the nth invented run. The outbox is sent in this order. */
export const runNamed = (n: number): string => `2031-01-0${n}T00-00-00-000Z-00000${n}`

const coverageOf = ({
  segments,
  reason
}: {
  readonly segments: ReadonlyArray<Segment.Encoded>
  readonly reason: string | undefined
}): Coverage.Encoded => {
  if (reason !== undefined) return { kind: "Unparsed", reason }
  return A.isReadonlyArrayEmpty(segments)
    ? { kind: "Idle" }
    : { kind: "Covered", segments: segments.length, size: A.reduce(segments, 0, (total, { size }) => total + size) }
}

/** Leave one run in the outbox as a capture would, and give the names of its segment files in the order of the files. */
export const queueRun = Effect.fnUntraced(function* (input: {
  readonly data: string
  readonly run: string
  readonly found: ReadonlyArray<Found>
}): Effect.fn.Return<ReadonlyArray<string>, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const digest = yield* Digest.Digest
  const folder = path.join(input.data, "outbox", input.run)
  yield* fs.makeDirectory(path.join(folder, "segments"), { recursive: true })
  const bySource = yield* Effect.forEach(
    input.found,
    Effect.fnUntraced(function* ({
      root,
      harness,
      table,
      files,
      reason
    }): Effect.fn.Return<
      { readonly receipt: Receipt.Encoded; readonly segments: ReadonlyArray<Segment.Encoded> },
      PlatformError.PlatformError
    > {
      const source = {
        harness: harness ?? "ClaudeCode",
        repository: "invented/widgets",
        root,
        capture: captureOf(table)
      } as const
      const segments = yield* Effect.forEach(
        files ?? [],
        Effect.fnUntraced(function* (file): Effect.fn.Return<Segment.Encoded, PlatformError.PlatformError> {
          const bytes = new TextEncoder().encode(
            `{"type":"user","timestamp":"2031-01-01T23:59:00Z","cwd":"/made/up","message":{"content":"${input.run} ${root} ${file}"}}\n`
          )
          const stored = packSegment(bytes)
          const sha256 = yield* digest.digestHex(Digest.sha256, stored)
          yield* fs.writeFile(path.join(folder, "segments", `${sha256}.seg`), stored)
          return {
            source,
            writer,
            file,
            sha256,
            cursor: { kind: "Bytes", from: 0, to: bytes.length },
            size: bytes.length,
            capturedAt: at
          }
        }),
        { concurrency: 1 }
      )
      return { segments, receipt: { source, writer, ranAt: at, coverage: coverageOf({ segments, reason }) } }
    }),
    { concurrency: 1 }
  )
  const segments = A.flatMap(bySource, (one) => one.segments)
  const receipts = yield* UnknownValue.FromJson.encodeEffect(A.map(bySource, (one) => one.receipt))
  yield* fs.writeFileString(path.join(folder, "receipts.json"), receipts)
  if (A.isReadonlyArrayNonEmpty(segments)) {
    const manifest = yield* UnknownValue.FromJson.encodeEffect({ writer, createdAt: at, segments, redactions: [] })
    yield* fs.writeFileString(path.join(folder, "manifest.json"), manifest)
  }
  return A.map(segments, ({ sha256 }) => `${sha256}.seg`)
})

/** What the Worker answers when it refuses a file: its own failure, or a credential that it does not know. */
const refusals = {
  Failed: { status: 500, body: '{"_tag":"InternalServerError"}' },
  Unauthorized: { status: 401, body: '{"_tag":"Unauthorized"}' }
} as const

/** A Worker that notes `<run>/<file>` for each file it takes, and fails on the one a test names. */
export const workerTaking = ({
  taken,
  failsOn,
  failsAs = "Failed"
}: {
  readonly taken: Ref.Ref<ReadonlyArray<string>>
  readonly failsOn?: string
  readonly failsAs?: keyof typeof refusals
}) =>
  Effect.provideService(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      const name = `${Str.replace("/runs/", "")(url.pathname)}/${url.searchParams.get("file") ?? ""}`
      const { status, body } = refusals[failsAs]
      return name === failsOn
        ? Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              new Response(body, { status, headers: { "content-type": "application/json" } })
            )
          )
        : Ref.update(taken, A.append(name)).pipe(
            Effect.as(HttpClientResponse.fromWeb(request, new Response(null, { status: 204 })))
          )
    })
  )
