/**
 * What becomes of a real file in a prepared browser: a long CSV, workbooks of one and two sheets, and files no reader
 * takes, each with the browser closed on the way. The rows and counts are those of the online import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { sayRowsInSheet } from "@inventory/catalog-web/Upload/RowCount.rules"
import { whichSheetHeading } from "@inventory/catalog-web/Upload/SheetsToPick.data"

import { chooseNote, lossNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { verifiedAfter } from "./ComparisonScreens.task.ts"
import { countsOf, sampleFile } from "./ImportSample.rules.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { storageEstimate } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { cold, press, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import type { MadeFile } from "./ReadinessFiles.task.ts"
import {
  madeCsv,
  madeWorkbook,
  mixedItems,
  refusedFiles,
  sheets,
  storedItems,
  twoSheets
} from "./ReadinessFiles.task.ts"
import type { Failure, Outcomes, ReadinessStand, Reading } from "./ReadinessStand.task.ts"
import {
  alone,
  isSaved,
  onlyEntry,
  openedCold,
  outcomesOffline,
  preparedFor,
  saveFile,
  savedOffline,
  wholeDraft
} from "./ReadinessStand.task.ts"
import { step, stepLimit } from "./Sample.task.ts"
import { chosenOffline, matchSku, opened } from "./SharingScreens.task.ts"
import { oneImport } from "./SharingStore.task.ts"

declare global {
  interface Window {
    /** Set once the page has handed a file to its reader, where a drill keeps the reader from getting it. */
    readerHeld?: boolean
  }
}

/**
 * How many items the copied inventory holds. The online inventory gets the same ones from a file.
 *
 * @category constants
 */
export const storedCount = 40

/** Sends the file from the first screen of the online import, and waits for its review. */
const uploaded = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly page: Page
    readonly file: MadeFile
  }): Effect.fn.Return<void, Failure> {
    const { file, page } = input
    yield* step(() => page.goto(stand.run.origin))
    yield* visible(page)(sampleFile.firstScreen)
    yield* selectFile(page)(file.path)
    yield* step(() =>
      page
        .getByText("Review " + file.name)
        .first()
        .waitFor({ timeout: 2 * stepLimit })
    )
  })

/**
 * Store online the items that the copied inventory holds.
 *
 * @category programs
 */
export const stocked = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure, FileSystem.FileSystem> {
    const file = yield* storedItems(stand.run)({ name: "stored-items.csv", rows: storedCount })
    yield* uploaded(stand)({ page, file })
    yield* press(page)(`Import ${storedCount} items`)
    yield* visible(page)("Imported " + file.name)
    yield* stand.run.mark("The online inventory holds what the copied one holds")
  })

const outcomesOnline = Effect.fn("journey.readiness.outcomesOnline")(function* (
  page: Page
): Effect.fn.Return<Outcomes, Failure> {
  const show = page.getByRole("group", { name: "Show", exact: true }).getByRole("button")
  yield* step(() => show.first().waitFor({ timeout: stepLimit }))
  const texts = yield* step(() => show.allInnerTexts())
  const counts = countsOf(texts)
  const of = (label: string) =>
    A.findFirst(counts, (count) => count.label === label).pipe(O.match({ onNone: () => 0, onSome: ({ n }) => n }))
  return {
    ready: of("Ready"),
    decide: of("Needs a decision"),
    cannot: of("Cannot import"),
    left: of("Left out"),
    already: of("Already there")
  }
})

const decodeChunks = S.decodeUnknownEffect(S.Array(S.Struct({ rows: StagedRow.Collection.FromJson })))

/** The rows the site stored for the online import of a file, in their order. */
const rowsOnline = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (fileName: string): Effect.fn.Return<ReadonlyArray<StagedRow>, Failure> {
    const { id, organizationId } = yield* oneImport(stand.store)(fileName)
    const stored = yield* stand.store((db) =>
      db
        .prepare("SELECT rowsJson AS rows FROM importChunk WHERE organizationId = ? AND importId = ? ORDER BY seq")
        .all(organizationId, id)
    )
    const chunks = yield* decodeChunks(stored).pipe(Effect.mapError(StepThrew.fromCause))
    return A.flatMap(chunks, ({ rows }) => rows)
  })

/** How Match and Review name the sheet that was read. */
const sheetWords = (name: string) => `Sheet “${name}”`

/** Checks that the offline Review names the sheet of a workbook on a line of its own, and none for a CSV. */
const reviewNamesSheet = (page: Page) =>
  Effect.fnUntraced(function* (read: {
    readonly name: string
    readonly sheet: O.Option<string>
  }): Effect.fn.Return<void, Failure> {
    const { name, sheet } = read
    yield* step(() => page.getByRole("heading", { name: "Review " + name, exact: true }).waitFor())
    const lines = yield* step(() => page.getByText(/^Sheet “/).allInnerTexts())
    yield* ensure(`The offline Review of ${name} names the sheets ${Formatter.formatJson(lines)}.`)(
      Eq.equals(lines, sheet.pipe(O.map(sheetWords), O.toArray))
    )
  })

/** Connects a closed browser until its copy of the inventory is whole, and closes it again. */
const inventoryCopied = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (profile: Profile): Effect.fn.Return<void, Failure, Scope.Scope> {
    const session = yield* opened(stand)({ profile, offline: false })
    yield* stand.offer(session.context)
    yield* session.navigate
    yield* verifiedAfter(session.page)("")
    yield* isSaved(session.page)
    yield* session.close
  })

/**
 * Import one file online as far as its review, and choose it offline in a browser that is closed in between. Both sides
 * must hold the same rows and count the same outcomes.
 */
const sameAsOnline = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly dana: Page
    readonly file: MadeFile
    readonly name: string
  }): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { dana, file, name } = input
    const { run } = stand
    yield* uploaded(stand)({ page: dana, file })
    const online = yield* outcomesOnline(dana)
    const stored = yield* rowsOnline(stand)(file.name)
    yield* run.mark(`${file.name}: reviewed online`)
    const profile = yield* preparedFor(alone(stand))(name)
    const chosenAt = yield* Clock.currentTimeMillis
    const first = yield* savedOffline(stand)({ profile, path: file.path })
    const savedMs = (yield* Clock.currentTimeMillis) - chosenAt
    yield* wholeDraft(first.page)(file)
    yield* first.close
    yield* inventoryCopied(stand)(profile)
    const again = yield* openedCold(stand)({ profile, words: "Inventory last verified" })
    yield* isSaved(again.page)
    const { draft } = yield* wholeDraft(again.page)(file)
    const saved = A.flatMap(draft.source.chunks, ({ rows }) => A.fromIterable(rows))
    yield* ensure(`${file.name} has other rows on this device than the online import stored.`)(Eq.equals(saved, stored))
    const offline = yield* outcomesOffline(again.page)
    yield* ensure(
      `${file.name} counts ${Formatter.formatJson(offline)} offline and ${Formatter.formatJson(online)} online.`
    )(Eq.equals(offline, online) && offline.ready + offline.decide + offline.already > 0)
    yield* reviewNamesSheet(again.page)({ name: file.name, sheet: draft.source.start.head.sheet })
    yield* screen(run)(again.page)(name + "-same-as-online")
    const { usage = 0 } = yield* storageEstimate(again.page)
    yield* again.close
    return { bytes: file.bytes, rows: file.rows, savedMs, usedBytes: usage, outcomes: offline }
  })

/**
 * Read a CSV just below the size limit and a workbook of one sheet offline, and compare both with the online import.
 *
 * @category programs
 */
export const realFiles = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (dana: Page): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
    yield* step(() => dana.goto(stand.run.origin + "/prepare-offline-import"))
    yield* visible(dana)(lossNote)
    yield* visible(dana)(chooseNote)
    yield* stocked(stand)(dana)
    const csv = yield* madeCsv(stand.run)({ name: "near-the-limit.csv", rows: 3000, full: true })
    const book = yield* madeWorkbook(stand.run)({ name: "one-sheet.xlsx", rows: 500 })
    const mixed = yield* mixedItems(stand.run)("every-outcome.csv")
    const outcomes = yield* sameAsOnline(stand)({ dana, file: mixed, name: "00-mixed" })
    return {
      mixed: outcomes,
      csv: yield* sameAsOnline(stand)({ dana, file: csv, name: "01-csv" }),
      workbook: yield* sameAsOnline(stand)({ dana, file: book, name: "02-workbook" })
    }
  })

/** Checks that the question names both sheets with their rows, and the one the app suggests. */
const asksForSheet = (page: Page) =>
  Effect.fnUntraced(function* (fileName: string): Effect.fn.Return<void, Failure> {
    yield* visible(page)(whichSheetHeading)
    yield* visible(page)(`“${fileName}” has 2 sheets with rows. Only the one you choose is read.`)
    const lines = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Read sheet / }) })
    const texts = yield* step(() => lines.locator("span.min-w-0").allInnerTexts())
    // The question counts the headings as a row too.
    const { other, suggested } = sheets
    const wanted = [
      `${suggested.name} · ${sayRowsInSheet(suggested.rows + 1)} · suggested`,
      `${other.name} · ${sayRowsInSheet(other.rows + 1)}`
    ]
    yield* ensure(`The question lists ${Formatter.formatJson(texts)}.`)(Eq.equals(texts, wanted))
  })

/**
 * Leave the question for a sheet open over a closed browser, then read the sheet that was not suggested.
 *
 * @category programs
 */
export const sheetQuestion = Effect.fn("journey.readiness.sheetQuestion")(function* (
  stand: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  const { run } = stand
  const file = yield* twoSheets(run)("two-sheets.xlsx")
  const profile = yield* preparedFor(alone(stand))("03-sheets")
  const asked = yield* chosenOffline(stand)({ profile, path: file.path })
  yield* asksForSheet(asked.page)(file.name)
  yield* asked.close
  const again = yield* openedCold(stand)({ profile, words: whichSheetHeading })
  yield* asksForSheet(again.page)(file.name)
  yield* screen(run)(again.page)("03-sheet-question")
  yield* press(again.page)("Read sheet " + sheets.other.name)
  yield* step(() =>
    again.page
      .getByText(`${file.name} · ${sheetWords(sheets.other.name)} · 5 of 15 fields matched`, { exact: true })
      .waitFor({ timeout: stepLimit })
  )
  yield* screen(run)(again.page)("03-sheet-match")
  yield* matchSku(again.page)
  yield* reviewNamesSheet(again.page)({ name: file.name, sheet: O.some(sheets.other.name) })
  yield* isSaved(again.page)
  const { draft } = yield* wholeDraft(again.page)(file)
  const names = A.flatMap(draft.source.chunks, ({ rows }) => A.map(A.fromIterable(rows), ({ cells }) => cells[1]?.text))
  yield* ensure("The rows are not those of the sheet that was pressed.")(
    O.contains(draft.source.start.head.sheet, sheets.other.name) &&
      A.every(names, (name, index) => name === `Oak Foam ${sheets.other.name} ${index}`)
  )
  yield* screen(run)(again.page)("03-sheet-read")
  yield* again.close
  return { sheets: 2, rows: names.length }
})

/** Keeps the file from the page's reader for as long as this browser is open. */
const holdReader = (page: Page) =>
  step(() =>
    page.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options)
          if (options?.name === "spreadsheet-reader")
            this.postMessage = () => {
              window.readerHeld = true
            }
        }
      }
    })
  )

/** Closes the browser while it reads a file. It keeps the file, and refuses it after the next start. */
const refusedAfterRestart = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly refused: Effect.Success<ReturnType<typeof refusedFiles>>[number]
  }): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const { profile, refused } = input
    const held = yield* opened(stand)({ profile, offline: true })
    const { page } = held
    yield* holdReader(page)
    yield* cold(held)(chooseNote)
    yield* selectFile(page)(refused.file.path)
    yield* step(() => page.waitForFunction(() => window.readerHeld === true, undefined, { timeout: stepLimit }))
    const { file: kept } = yield* onlyEntry(page)
    yield* ensure("The file was handed to its reader before this device kept it.")(O.isSome(kept))
    yield* held.close
    const again = yield* openedCold(stand)({ profile, words: refused.words })
    const { file: forgotten } = yield* onlyEntry(again.page)
    yield* ensure("A refused file is still kept as the one to read.")(O.isNone(forgotten))
    return again
  })

/**
 * Refuse files with words a person can act on, and two of them once more after the tab closed during the read. The
 * browser stays prepared, and the next file is saved.
 *
 * @category programs
 */
export const refusals = Effect.fn("journey.readiness.refusals")(function* (
  stand: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  const { run } = stand
  const refused = yield* refusedFiles(run)
  const profile = yield* preparedFor(alone(stand))("04-refused")
  const session = yield* opened(stand)({ profile, offline: true })
  yield* cold(session)(chooseNote)
  yield* screen(run)(session.page)("04-file-choice")
  yield* Effect.forEach(
    refused,
    ({ file, words }) => selectFile(session.page)(file.path).pipe(Effect.andThen(visible(session.page)(words))),
    { concurrency: 1, discard: true }
  )
  yield* screen(run)(session.page)("04-refused")
  yield* session.close

  const [document, long] = refused
  if (document === undefined || long === undefined)
    return yield* JourneyFailed.make({ message: "No file to close the browser over" })
  const second = yield* refusedAfterRestart(stand)({ profile, refused: long })
  yield* screen(run)(second.page)("04-too-long-after-restart")
  yield* second.close
  const again = yield* refusedAfterRestart(stand)({ profile, refused: document })
  yield* screen(run)(again.page)("04-refused-after-restart")
  const good = yield* madeCsv(run)({ name: "after-refusals.csv", rows: 30 })
  yield* saveFile(again.page)(good)
  yield* wholeDraft(again.page)(good)
  yield* again.close
  return { refused: refused.length + 2, rows: good.rows }
})
