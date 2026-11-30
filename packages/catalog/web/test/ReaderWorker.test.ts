/**
 * The reader worker tells the page how a read went, and a failure crosses whole. The claims that would hurt most if
 * wrong: a crash in the reader leaves no record (its cause must cross with its stack, for the page to write it), a
 * chunk of the reader's code that did not load after a deploy reads as a bug, and a file moved on disk after it was
 * chosen reads as a bug. The worker runs here as the browser runs it: its module sets `self.onmessage`, and what it posts
 * is what the page would receive.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { ChunkNotLoaded } from "@inventory/client/Chunk"
import { FileMoved } from "@inventory/client/File"

import type { ReadRequest } from "../src/internal/protocol.ts"
import { ReadMessage, ReaderCause } from "../src/internal/protocol.ts"

// The worker's global scope: what it posts is what the page would receive, and each handler its module sets is kept.
const scope = vi.hoisted(() => {
  const posted: Array<unknown> = []
  const handlers: Array<unknown> = []
  const fake = {
    postMessage: (message: unknown) => posted.push(message),
    set onmessage(handler: unknown) {
      handlers.push(handler)
    }
  }
  Object.assign(globalThis, { self: fake })
  return { posted, handlers }
})

/**
 * What the CSV reader's chunk does when it is fetched: load as built, not load (a deploy replaced it), or break while it
 * reads (a bug).
 */
type CsvChunk = "built" | "missing" | "broken"

/** What the platform hands back when it fails: a body whose stream fails with `reason`, so reading it rejects. */
const failing = (reason: unknown) =>
  new Response(new ReadableStream({ start: (controller) => controller.error(reason) }))

/** Starts a fresh worker with the CSV chunk as `csv` says, hands it `file`, and answers what it posted but progress. */
const readIn = Effect.fn("test.readIn")(function* (input: {
  readonly csv: CsvChunk
  readonly file: File
}): Effect.fn.Return<ReadonlyArray<ReadMessage>> {
  scope.posted.length = 0
  vi.resetModules()
  if (input.csv === "built") vi.doUnmock("../src/internal/spreadsheet/csv.ts")
  // The CSV chunk as the worker meets it when it did not load or breaks: `read.ts` takes `readCsv` and `pieceChars`.
  else if (input.csv === "missing")
    // Asking for the chunk rejects, as a failed fetch does.
    vi.doMock("../src/internal/spreadsheet/csv.ts", () =>
      throwInTest(new DOMException("Failed to fetch dynamically imported module", "NetworkError"))
    )
  else
    vi.doMock("../src/internal/spreadsheet/csv.ts", () => ({
      pieceChars: 256 * 1024,
      readCsv: () => Effect.die(new DOMException("The reader broke on a cell", "InvalidStateError"))
    }))
  yield* Effect.promise(() => import("../src/internal/reader.worker.ts"))
  const request: ReadRequest.Encoded = { file: input.file, sheet: null }
  const onmessage = A.last(scope.handlers).pipe(O.filter(P.isFunction))
  assertTrue(O.isSome(onmessage), "the worker's module set no self.onmessage")
  onmessage.value({ data: request })
  // Until the worker has said how the read ended, for at most ten seconds: a fixed wait is too short on a busy machine.
  const said = Effect.sync(() =>
    A.filter(scope.posted, (message): message is ReadMessage => !ReadMessage.$is("Progress")(message))
  )
  return yield* said.pipe(
    Effect.repeat({ until: A.isReadonlyArrayNonEmpty, schedule: Schedule.spaced("50 millis"), times: 200 })
  )
})

/** The one message the worker posted, which must be of `tag`. */
const onlyOne = <Tag extends ReadMessage["_tag"]>(input: {
  readonly said: ReadonlyArray<ReadMessage>
  readonly tag: Tag
}) => {
  const first = A.head(A.filter(input.said, ReadMessage.$is(input.tag)))
  assertTrue(input.said.length === 1 && O.isSome(first), `expected one ${input.tag}, got ${input.said.length} messages`)
  return first.value
}

const csvFile = () => new File(["SKU,Item\nBRK-040,Steel bracket\n"], "items.csv")

describe("the reader worker", () => {
  it.live(
    "reads a file it can read, as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const said = yield* readIn({ csv: "built", file: csvFile() })
      const kinds = [
        ReadMessage.$is("Head")(said[0]),
        ReadMessage.$is("Chunk")(said[1]),
        ReadMessage.$is("Done")(said[2])
      ]
      expect([said.length, ...kinds]).toEqual([3, true, true, true])
    })
  )

  it.live(
    "says a file moved on disk after it was chosen as the file's own, never a crash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const gone = Object.assign(new File(["SKU\n"], "items.csv"), {
        arrayBuffer: () =>
          failing(new DOMException("The requested file could not be read", "NotReadableError")).arrayBuffer()
      })
      const said = yield* readIn({ csv: "built", file: gone })
      const moved = yield* S.decodeEffect(FileMoved)(onlyOne({ said, tag: "Moved" }).error)
      expect(S.is(FileMoved)(moved)).toBe(true)
    })
  )

  it.live(
    "says a chunk of its code that did not load as a newer version, never a crash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const said = yield* readIn({ csv: "missing", file: csvFile() })
      const outdated = yield* S.decodeEffect(ChunkNotLoaded)(onlyOne({ said, tag: "Outdated" }).error)
      expect(S.is(ChunkNotLoaded)(outdated)).toBe(true)
    })
  )

  it.live(
    "sends a crash with its whole cause and the stack, for the page's one record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const said = yield* readIn({ csv: "broken", file: csvFile() })
      const crashed = onlyOne({ said, tag: "Crashed" })
      const crash = yield* S.decodeEffect(ReaderCause)(crashed.cause)
      const pretty = Cause.pretty(crash)
      expect(Cause.hasDies(crash)).toBe(true)
      expect(pretty).toContain("The reader broke on a cell")
      // The stack crossed: the frames of where it broke, not only its message.
      expect(pretty).toMatch(/\n\s+at /)
      // The person still reads the reader's sentence, never the defect's text.
      expect(crashed.message).toBe(
        '"items.csv" could not be read. Try again, and reload the page if it keeps happening.'
      )
    })
  )
})
