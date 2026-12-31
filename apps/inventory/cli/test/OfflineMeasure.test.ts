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
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { JsonValue } from "@beep/schema/Wire"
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

import type { JourneyFailed, StepThrew } from "../src/commands/Journey/Journey.errors.ts"
import { untilRefused } from "../src/commands/OfflineMeasure/FileReading.task.ts"
import type { Conditions, Phase } from "../src/commands/OfflineMeasure/OfflineMeasure.schema.ts"
import {
  FileReading,
  Measured,
  Outcome,
  Seen,
  SpaceReading
} from "../src/commands/OfflineMeasure/OfflineMeasure.schema.ts"
import { editUntilRefused } from "../src/commands/OfflineMeasure/SpaceReading.task.ts"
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
  { kind: "Csv", rows: 300, full: false, columns: O.none() },
  { kind: "Workbook", rows: 300, full: false, columns: O.none() },
  { kind: "Csv", rows: 5000, full: true, columns: O.none() },
  { kind: "Workbook", rows: 1000, full: true, columns: O.none() },
  { kind: "Csv", rows: 300, full: false, columns: O.some(60) }
] satisfies ReadonlyArray<Wanted>)(
  "makes a $kind of $rows rows that all review as Ready (full: $full, columns: $columns)",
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
      const inventory = yield* syntheticInventory({ count: 3, matching: false })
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
      const old = yield* ask(`offset=1_0&handle=${full.handle}&live=true`)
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
      Effect.succeed(phaseOf({ phase: "Choose", outcome: Outcome.cases.Done.make({ took, seen: Seen.make({}) }) })),
      Effect.succeed(phaseOf({ phase: "FirstEdit", outcome: Outcome.cases.Refused.make({ took, why: "Save" }) })),
      Effect.die(Invariant.make({ message: "A phase ran after a refused one" }))
    ])
    expect(A.map(reached, ({ phase }) => phase)).toEqual(["Choose", "FirstEdit"])
  })
)

const written = {
  commit: "14bd5b3b3958b1eec1676aa7f11155b7953e4257",
  changed: false,
  browser: "Chromium 1",
  system: "Linux",
  processors: 10,
  memory: 4096,
  spare: 2048,
  spareAfter: 1024,
  pressure: 0,
  pressureAfter: 0.5,
  waited: 0.1,
  load: 0.5,
  method: "As written."
} satisfies Conditions.Encoded

it.effect(
  "prints sizes in bytes and times in milliseconds, and leaves out what was not measured",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const printed = yield* JsonValue.FromJson.encodeEffect({
      record: "FileReading",
      kind: "Csv",
      rows: 25,
      columns: 15,
      items: 0,
      size: 8778,
      conditions: written,
      phases: [
        { phase: "Choose", outcome: { _tag: "Done", took: 5, seen: { rows: 25, waited: 3, reading: 1 } }, peak: 2048 }
      ]
    } satisfies FileReading.Encoded)
    const reading = yield* FileReading.Json.decodeEffect(printed)
    const [chosen] = reading.phases
    expect(chosen?.outcome.took).toEqual(took)
    expect(chosen?.stored).toEqual(O.none())
    const again = yield* FileReading.Json.encodeEffect(reading)
    expect(again).toBe(printed)
  })
)

it.effect(
  "prints the storage limit of an attempt only where there was one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const record = {
      record: "SpaceReading",
      items: 3,
      conditions: written,
      attempts: [
        { tried: "Save", before: 10, after: 12, outcome: { _tag: "Done", took: 5, seen: {} }, aborted: [] },
        {
          tried: "Save again",
          limit: 13,
          before: 12,
          after: 12,
          outcome: { _tag: "Refused", took: 5, why: "Save" },
          aborted: ["QuotaExceededError"]
        }
      ]
    } satisfies SpaceReading.Encoded
    const reading = yield* S.decodeEffect(SpaceReading)(record)
    expect(A.map(reading.attempts, ({ limit }) => limit)).toEqual([O.none(), O.some(ByteSize.bytes(13))])
    const printed = yield* SpaceReading.encodeJson(reading)
    const again = yield* S.decodeEffect(JsonValue.FromJson)(printed)
    expect(again).toEqual(record)
  })
)

const done = Outcome.cases.Done.make({ took, seen: Seen.make({}) })
const refused = Outcome.cases.Refused.make({ took, why: "Save" })

/** What the edits after the first come to, when they end as given and then well. */
const answering = Effect.fn("answering")(function* (
  outcomes: ReadonlyArray<Outcome>
): Effect.fn.Return<Effect.Success<ReturnType<typeof editUntilRefused>>, JourneyFailed | StepThrew> {
  return yield* editUntilRefused({
    limits: { fill: Effect.void, attempt: ({ run }) => run },
    edit: (nth) =>
      A.get(outcomes, nth - 2).pipe(
        O.getOrElse(() => done),
        Effect.succeed
      )
  })
})

it.effect(
  "says of the last edit on a full disk whether it was refused, also when none was",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, JourneyFailed | StepThrew> {
    const one = yield* answering([done, refused])
    expect(one).toEqual({ nth: 3, last: refused })
    const none = yield* answering([])
    expect(none).toEqual({ nth: 7, last: done })
  })
)
