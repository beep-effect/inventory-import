/**
 * `offline-measure`: what a file costs the offline import in time, memory and stored bytes, and what it does when the
 * disk is full. Each command prints one record as JSON on standard output and its progress on standard error.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"

import { maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import type { BrowserMissing, StepThrew } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import type { Journey } from "../Journey/Journey.service.ts"
import { journeyFailures } from "../Journey/Journey.service.ts"
import { readingOf } from "./FileReading.task.ts"
import { FileReading, SpaceReading } from "./OfflineMeasure.schema.ts"
import { SpaceWalk, spaceReading } from "./SpaceReading.task.ts"
import { syntheticFile } from "./SyntheticFile.rules.ts"

const name = "offline-measure"

const failures = () => {
  const { BrowserMissing, JourneyFailed, StepThrew } = journeyFailures({
    name,
    stepMessage: () => "The browser could not be driven."
  })
  return { BrowserMissing, JourneyFailed, StepThrew }
}

type Services = App | Digest.Digest | FileSystem.FileSystem | Journey

type Failure = BrowserMissing | JourneyFailed | StepThrew | ToolUnstarted

/** The record, alone on standard output. */
const printed = Effect.fn("OfflineMeasure.printed")(function* (
  record: Effect.Effect<string, S.SchemaError>
): Effect.fn.Return<void, JourneyFailed> {
  const json = yield* record.pipe(JourneyFailed.mapError())
  yield* Console.log(json)
})

const sampleFile = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  return yield* fs.readFile(app.file("public/samples/items_clean.csv")).pipe(JourneyFailed.mapError())
})

const sampleCommand = Command.make(
  "sample",
  {},
  Effect.fn("OfflineMeasure.sample")(function* (): Effect.fn.Return<void, Failure, Services> {
    const bytes = yield* sampleFile
    const reading = yield* readingOf({ kind: "Csv", bytes, rows: 25 })
    yield* printed(FileReading.Json.encodeEffect(reading))
  }, Effect.catchTags(failures()))
).pipe(
  Command.withDescription("Measure the clean 25-row sample and print one record as JSON"),
  example({ words: "", does: "Prints the times, peak memory and stored bytes of the clean sample" })
)

const rowsFlag = Flag.Int("rows").pipe(
  Flag.withDescription("How many data rows the file has, at most what the reader takes"),
  Flag.filter(Num.between({ minimum: 1, maximum: maxStagedRows }), () => `Give a row count from 1 to ${maxStagedRows}.`)
)
const workbookFlag = Flag.Boolean("workbook").pipe(
  Flag.withDescription(
    "Write a workbook instead of a CSV. It is saved with the worker alone, without the app's own file check"
  ),
  Flag.withDefault(false)
)
const fullFlag = Flag.Boolean("full").pipe(
  Flag.withDescription("Lengthen every row until the file is just under the reader's size limit"),
  Flag.withDefault(false)
)

const fileCommand = Command.make(
  "file",
  { rows: rowsFlag, workbook: workbookFlag, full: fullFlag },
  Effect.fn("OfflineMeasure.file")(function* (input): Effect.fn.Return<void, Failure, Services> {
    const { full, rows, workbook } = input
    const kind = workbook ? "Workbook" : "Csv"
    const bytes = yield* syntheticFile({ kind, rows, full }).pipe(JourneyFailed.mapError())
    const reading = yield* readingOf({ kind, bytes, rows })
    yield* printed(FileReading.Json.encodeEffect(reading))
  }, Effect.catchTags(failures()))
).pipe(
  Command.withDescription("Measure a synthetic file of a given row count and print one record as JSON"),
  examples([
    { words: "--rows 50000", does: "Measures a CSV of 50,000 short rows" },
    { words: "--rows 50000 --full", does: "Measures a CSV of 50,000 rows just under the reader's 10 MiB" },
    { words: "--rows 5000 --workbook", does: "Measures a workbook of 5,000 rows, saved and read back in a new browser" }
  ])
)

const itemsFlag = Flag.Int("items").pipe(
  Flag.withDescription("How many items the copied inventory holds. With 0 there is no feed"),
  Flag.filter(Num.between({ minimum: 0, maximum: 20_000 }), () => "Give 0 to 20,000 items."),
  Flag.withDefault(20_000)
)

const firstFileFlag = rowsFlag.pipe(
  Flag.withDescription("Save a first CSV of so many rows on the full disk, instead of editing the sample. No feed"),
  Flag.optional
)

const spaceCommand = Command.make(
  "space",
  { items: itemsFlag, rows: firstFileFlag },
  Effect.fn("OfflineMeasure.space")(function* ({ items, rows }): Effect.fn.Return<void, Failure, Services> {
    const walk = rows.pipe(
      O.match({
        onNone: () => SpaceWalk.Edits({ items }),
        onSome: (count) => SpaceWalk.FirstFile({ rows: count })
      })
    )
    const reading = yield* spaceReading(walk)
    yield* printed(SpaceReading.encodeJson(reading))
  }, Effect.catchTags(failures()))
).pipe(
  Command.withDescription("Fill the browser's storage and print what saving, reading and reloading do then"),
  examples([
    { words: "", does: "Prints what a save does when full, with a copied inventory and its feed" },
    { words: "--items 0", does: "Prints the same without a feed" },
    { words: "--rows 5000", does: "Prints what the first save of a CSV of 5,000 rows does when full" }
  ])
)

/**
 * The `offline-measure` group.
 *
 * @category commands
 */
export const offlineMeasureCommand = Command.make(name).pipe(
  Command.withDescription("Measure what a file costs the offline import, in Chromium on this Linux machine"),
  example({ words: "--help", does: "Lists what can be measured" }),
  Command.withSubcommands([sampleCommand, fileCommand, spaceCommand]),
  Command.provide(Digest.layerWebCrypto)
)
