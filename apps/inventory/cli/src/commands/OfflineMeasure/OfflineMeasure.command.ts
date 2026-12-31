/**
 * `offline-measure`: what a file costs the offline import in time, memory and stored bytes, and what it does when the
 * disk is full. Each command prints one record as JSON on standard output and its progress on standard error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { maxColumns } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import { App } from "../../App.service.ts"
import type { CommandFailed, ToolUnstarted } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import type { BrowserMissing, StepThrew } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import type { Journey } from "../Journey/Journey.service.ts"
import { journeyFailures } from "../Journey/Journey.service.ts"
import type { Reading } from "./FileReading.task.ts"
import { readingOf } from "./FileReading.task.ts"
import { firstLine } from "./MeasureSession.task.ts"
import { FileReading, SpaceReading } from "./OfflineMeasure.schema.ts"
import { pageSite } from "./PageSite.task.ts"
import { SpaceWalk, spaceReading } from "./SpaceReading.task.ts"
import { plainColumns, repeatedSample, syntheticFile } from "./SyntheticFile.rules.ts"

const name = "offline-measure"

const failures = () => {
  const { BrowserMissing, JourneyFailed, StepThrew } = journeyFailures({
    name,
    stepMessage: ({ thrown }) => `The browser could not be driven: ${firstLine(thrown)}`
  })
  return { BrowserMissing, JourneyFailed, StepThrew }
}

type Services =
  | App
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest
  | FileSystem.FileSystem
  | HttpClient.HttpClient
  | Journey
  | Path.Path
  | Stdio.Stdio

type Failure = BrowserMissing | CommandFailed | JourneyFailed | StepThrew | ToolUnstarted

/** The record, alone on standard output. */
const printed = Effect.fn("OfflineMeasure.printed")(function* (
  record: Effect.Effect<string, S.SchemaError>
): Effect.fn.Return<void, JourneyFailed> {
  const json = yield* record.pipe(JourneyFailed.mapError())
  yield* Console.log(json)
})

const sampleRows = 25
/**
 * The most rows a file made here has. It is the command's own bound, above what one import takes, so a refusal of a
 * larger file can be measured too, and a local build with a higher `maxStagedRows` can be read with the same command.
 */
const mostRows = 50_000
/** What a reading past the import limit holds, for the help of each flag that sets rows. */
const pastLimit = `The app takes ${maxStagedRows} at most: past that the record holds its refusal`

/** Each measured edit changes a row of its own: one, nine more and one from a second tab. */
const editedRows = 11
const enoughRows = Flag.filter(
  Num.between({ minimum: editedRows, maximum: mostRows }),
  () => `Give a row count from ${editedRows} to ${mostRows}: a run edits ${editedRows} rows.`
)

const sampleFile = Effect.fnUntraced(function* (
  rows: number
): Effect.fn.Return<Uint8Array, JourneyFailed, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const path = app.file("public/samples/items_clean.csv")
  if (rows === sampleRows) return yield* fs.readFile(path).pipe(JourneyFailed.mapError())
  const sample = yield* fs.readFileString(path).pipe(JourneyFailed.mapError())
  return new TextEncoder().encode(repeatedSample({ sample, rows }))
})

const copiedFlag = Flag.Int("items").pipe(
  Flag.withDescription(
    "Copy an inventory of so many items beside the file. The first rows of a synthetic file match it"
  ),
  Flag.filter(Num.between({ minimum: 0, maximum: 20_000 }), () => "Give 0 to 20,000 items."),
  Flag.withDefault(0)
)
const runsFlag = Flag.Int("runs").pipe(
  Flag.withDescription("How often to take the reading, each in a new profile on the same build"),
  Flag.filter(Num.between({ minimum: 1, maximum: 10 }), () => "Give 1 to 10 runs."),
  Flag.withDefault(1)
)
const upgradeFlag = Flag.Boolean("upgrade").pipe(
  Flag.withDescription("Save the file with the version before, then time the opening that upgrades it"),
  Flag.withDefault(false)
)

/** Build once and print each run's record as soon as it is taken. */
const readings = Effect.fnUntraced(function* (input: {
  readonly wanted: Reading
  readonly runs: number
}): Effect.fn.Return<void, Failure, Services | Scope.Scope> {
  const { runs, wanted } = input
  const site = yield* pageSite(wanted.items)
  const one = readingOf({ site, wanted }).pipe(
    Effect.tap((reading) => printed(FileReading.Json.encodeEffect(reading))),
    // The record holds what was reached. The command still ends in a failure, so that nobody takes it for a whole run.
    Effect.flatMap(({ stopped }) =>
      O.match(stopped, {
        onNone: () => Effect.void,
        onSome: (why) => JourneyFailed.make({ message: `The run stopped before its last phase: ${why}` })
      })
    )
  )
  yield* Effect.forEach(A.range(1, runs), () => one, { concurrency: 1, discard: true })
}, Effect.scoped)

const repeatFlag = Flag.Int("rows").pipe(
  Flag.withDescription(`Repeat the sample's rows until there are so many, each with a SKU of its own. ${pastLimit}`),
  enoughRows,
  Flag.withDefault(sampleRows)
)

const sampleCommand = Command.make(
  "sample",
  { rows: repeatFlag, items: copiedFlag, runs: runsFlag },
  Effect.fn("OfflineMeasure.sample")(function* ({ items, rows, runs }): Effect.fn.Return<void, Failure, Services> {
    const bytes = yield* sampleFile(rows)
    yield* readings({ runs, wanted: { kind: "Csv", bytes, rows, columns: 15, filled: true, items, upgrade: false } })
  }, Effect.catchTags(failures()))
).pipe(
  Command.withDescription("Measure the clean sample on the offline page and print one JSON record a run"),
  examples([
    { words: "", does: "Prints the times, peak memory and stored bytes of the clean sample" },
    { words: "--rows 3000", does: "Measures its rows repeated to 3,000, each with a SKU of its own" },
    { words: "--items 1000", does: "Measures it beside a copied inventory of 1,000 items" }
  ])
)

const rowsFlag = Flag.Int("rows").pipe(
  Flag.withDescription(`How many data rows the file has. ${pastLimit}`),
  enoughRows
)
const columnsFlag = Flag.Int("columns").pipe(
  Flag.withDescription("How many columns the file has. Those past the first eight are empty, unless --filled is given"),
  Flag.filter(
    Num.between({ minimum: plainColumns, maximum: maxColumns }),
    () => `Give ${plainColumns} to ${maxColumns} columns.`
  ),
  Flag.withDefault(plainColumns)
)
const filledFlag = Flag.Boolean("filled").pipe(
  Flag.withDescription("Put a value of four digits in every cell past the first eight columns"),
  Flag.withDefault(false)
)
const workbookFlag = Flag.Boolean("workbook").pipe(
  Flag.withDescription("Write a workbook instead of a CSV"),
  Flag.withDefault(false)
)
const fullFlag = Flag.Boolean("full").pipe(
  Flag.withDescription("Lengthen every row until the file is just under the reader's size limit"),
  Flag.withDefault(false)
)

const fileCommand = Command.make(
  "file",
  {
    rows: rowsFlag,
    columns: columnsFlag,
    filled: filledFlag,
    workbook: workbookFlag,
    full: fullFlag,
    items: copiedFlag,
    upgrade: upgradeFlag,
    runs: runsFlag
  },
  Effect.fn("OfflineMeasure.file")(function* (input): Effect.fn.Return<void, Failure, Services> {
    const { columns, filled, full, items, rows, runs, upgrade, workbook } = input
    if (upgrade && workbook)
      return yield* JourneyFailed.make({
        message: "The version before could not store a workbook. Give --upgrade without --workbook."
      })
    const kind = workbook ? "Workbook" : "Csv"
    const bytes = yield* syntheticFile({ kind, rows, full, columns: O.some(columns), filled }).pipe(
      JourneyFailed.mapError()
    )
    const written = full ? columns + 1 : columns
    yield* readings({ runs, wanted: { kind, bytes, rows, columns: written, filled, items, upgrade } })
  }, Effect.catchTags(failures()))
).pipe(
  Command.withDescription("Measure a synthetic file on the offline page and print one JSON record a run"),
  examples([
    { words: "--rows 3000", does: "Measures a CSV of 3,000 short rows, the most one import takes" },
    { words: "--rows 3000 --full --upgrade", does: "Measures the longest CSV, first saved by the version before" },
    { words: "--rows 3000 --workbook --runs 3", does: "Measures a workbook of 3,000 rows three times" }
  ])
)

const itemsFlag = Flag.Int("items").pipe(
  Flag.withDescription("How many items the copied inventory holds. With 0 there is no feed"),
  Flag.filter(Num.between({ minimum: 0, maximum: 20_000 }), () => "Give 0 to 20,000 items."),
  Flag.withDefault(20_000)
)

const firstFileFlag = Flag.Int("rows").pipe(
  Flag.filter(Num.between({ minimum: 1, maximum: mostRows }), () => `Give a row count from 1 to ${mostRows}.`),
  Flag.withDescription(
    `Save a first CSV of so many rows on the full disk, instead of editing the sample. No feed. ${pastLimit}`
  ),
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
    { words: "--rows 3000", does: "Prints what the first save of a CSV of 3,000 rows does when full" }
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
