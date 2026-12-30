/**
 * The measuring command's own parts: the files it makes, the inventory it serves, when it stops and what it prints.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { XlsxStringifyError } from "@beep/xlsx/XlsxError"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"
import { Invariant } from "@inventory/kernel/Invariant"

import { untilRefused } from "../src/commands/OfflineMeasure/FileReading.task.ts"
import type { Phase } from "../src/commands/OfflineMeasure/OfflineMeasure.schema.ts"
import { FileReading, Measured, Outcome, Seen } from "../src/commands/OfflineMeasure/OfflineMeasure.schema.ts"
import type { Wanted } from "../src/commands/OfflineMeasure/SyntheticFile.rules.ts"
import { syntheticFile } from "../src/commands/OfflineMeasure/SyntheticFile.rules.ts"
import { syntheticInventory } from "../src/commands/OfflineMeasure/SyntheticInventory.task.ts"

const made = Effect.fnUntraced(function* (
  wanted: Wanted
): Effect.fn.Return<
  { readonly size: number; readonly counts: Review["counts"] },
  ChunkNotLoaded | FileMoved | FileProblem | XlsxStringifyError
> {
  const bytes = yield* syntheticFile(wanted)
  const file = new File([new Uint8Array(bytes)], wanted.kind === "Csv" ? "made.csv" : "made.xlsx")
  const read = yield* readSpreadsheet({ file, sheet: O.none(), onProgress: () => {} })
  const { counts } = review({
    formatters: englishReviewFormatters,
    table: stageTable({ table: read }),
    choices: [],
    decisions: {},
    storedItems: [],
    ...noHistory
  })
  return { size: bytes.length, counts }
})

it.effect.each([
  { kind: "Csv", rows: 300, full: false },
  { kind: "Workbook", rows: 300, full: false },
  { kind: "Csv", rows: 5000, full: true },
  { kind: "Workbook", rows: 1000, full: true }
] satisfies ReadonlyArray<Wanted>)(
  "makes a $kind of $rows rows that all review as Ready (full: $full)",
  Effect.fnUntraced(function* (wanted): Effect.fn.Return<
    void,
    ChunkNotLoaded | FileMoved | FileProblem | XlsxStringifyError
  > {
    const { counts, size } = yield* made(wanted)
    expect(counts).toMatchObject({ rows: wanted.rows, ready: wanted.rows, needs: 0 })
    const limit = wanted.kind === "Csv" ? maxFileBytes.csv : maxFileBytes.xlsx
    expect(size).toBeLessThan(limit)
    // "Just under": within 2 percent of what the reader takes.
    expect(size > limit * 0.98).toBe(wanted.full)
  })
)

layer(Digest.layerWebCrypto)("the synthetic inventory", (it) => {
  it.effect(
    "serves the whole inventory, then sends a reader of it to an empty one once released",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const inventory = yield* syntheticInventory(3)
      const ask = Effect.fnUntraced(function* (
        query: string
      ): Effect.fn.Return<{ readonly status: number; readonly handle: string | null; readonly text: string }> {
        const answer = yield* inventory.shape(new URL(`http://127.0.0.1/shape?${query}`))
        const response = HttpServerResponse.toWeb(answer)
        const text = yield* Effect.promise(() => response.text())
        return { status: response.status, handle: response.headers.get("electric-handle"), text }
      })
      const items = (text: string) => A.length(A.fromIterable(Str.matchAll(/"kind":"Item"/g)(text)))

      const full = yield* ask("offset=-1")
      expect({ status: full.status, items: items(full.text) }).toEqual({ status: 200, items: 3 })

      yield* inventory.release
      const old = yield* ask(`offset=1_0&handle=${full.handle}`)
      expect(old.status).toBe(409)
      expect(old.text).toContain("must-refetch")

      const empty = yield* ask(`offset=-1&handle=${old.handle}`)
      expect({ status: empty.status, items: items(empty.text) }).toEqual({ status: 200, items: 0 })
      expect(empty.text).toContain('"kind":"Coverage"')
    })
  )
})

const took = Duration.millis(5)
const phaseOf = (input: { readonly phase: Phase; readonly outcome: Outcome }) =>
  Measured.make({ ...input, peak: O.some(ByteSize.kibibytes(2)), stored: O.none() })

it.effect(
  "keeps the refused phase in the record and runs nothing after it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const reached = yield* untilRefused([
      Effect.succeed(phaseOf({ phase: "Read", outcome: Outcome.cases.Done.make({ took, seen: Seen.make({}) }) })),
      Effect.succeed(phaseOf({ phase: "Choose", outcome: Outcome.cases.Refused.make({ took, why: "Save" }) })),
      Effect.die(Invariant.make({ message: "A phase ran after a refused one" }))
    ])
    expect(A.map(reached, ({ phase }) => phase)).toEqual(["Read", "Choose"])
  })
)

it.effect(
  "prints sizes in bytes and times in milliseconds, and leaves out what was not measured",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const printed =
      '{"record":"FileReading","kind":"Csv","rows":25,"size":8778,"conditions":{"commit":"14bd5b3b3958b1eec1676aa7f11155b7953e4257","changed":false,"browser":"Chromium 1","system":"Linux","processors":10,"memory":4096,"spare":2048,"spareAfter":1024,"pressure":0,"pressureAfter":0.5,"waited":0.1,"load":0.5,"method":"As written."},"phases":[{"phase":"Read","outcome":{"_tag":"Done","took":5,"seen":{"rows":25}},"peak":2048}]}'
    const reading = yield* FileReading.Json.decodeEffect(printed)
    const [read] = reading.phases
    expect(read?.outcome.took).toEqual(took)
    expect(read?.stored).toEqual(O.none())
    const again = yield* FileReading.Json.encodeEffect(reading)
    expect(again).toBe(printed)
  })
)
