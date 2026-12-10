/**
 * Imports the messy sample on an already running local app as `journey import-sample` does, then takes it back on the
 * Result step as a person does. It reads the Items page before and after, the take-back's confirm, the Result step
 * after it and the Activity line, keeps a screenshot of each and a record of what it read in the evidence folder, and
 * fails when an item the import created is still listed or the take-back is not recorded with what it removed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { Page } from "playwright-core"

import { example } from "../../Door.data.ts"
import { judged, opened, play, shot, step, stepLimit } from "./ImportSample.command.ts"
import { differences, sampleFile, seenLines, spaced } from "./ImportSample.rules.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { threwLine } from "./Journey.rules.ts"
import type { Journey } from "./Journey.service.ts"
import type { TookBackSeen } from "./TakeBack.rules.ts"
import {
  takeBackDifferences,
  takeBackWords,
  tookBackDiffer,
  tookBackJson,
  tookBackLines,
  tookBackPassed
} from "./TakeBack.rules.ts"

/** How long the Activity page has to show the take-back's line before the journey says it shows none. */
const activityLimit = 15_000

/** The Items page opened from the side bar, and the line under its title once its count is there. */
const itemsLine = Effect.fn("journey.takeBack.itemsLine")(function* (page: Page): Effect.fn.Return<string, StepThrew> {
  yield* step(() => page.getByRole("link", { name: "Items", exact: true }).first().click())
  const line = page.getByText(/^(\d[\d,]* items?\b|No items yet)/).first()
  yield* step(() => line.waitFor({ timeout: stepLimit }))
  const words = yield* step(() => line.innerText())
  return spaced(words)
})

/** The Activity page opened from the side bar, and its take-back row if it shows one in time. */
const activityRow = Effect.fn("journey.takeBack.activityRow")(function* (
  page: Page
): Effect.fn.Return<O.Option<string>, StepThrew> {
  yield* step(() => page.getByRole("link", { name: "Activity", exact: true }).first().click())
  // The page opens on the review's decisions; the take-back is in its audit trail, "Events".
  yield* step(() =>
    page
      .getByRole("button", { name: /^Events\b/ })
      .first()
      .click({ timeout: stepLimit })
  )
  const row = page.getByRole("row").filter({ hasText: takeBackWords.activity }).first()
  const shown = yield* step(() => row.waitFor({ timeout: activityLimit })).pipe(
    Effect.as(true),
    Effect.catchTag("StepThrew", () => Effect.succeed(false))
  )
  if (!shown) return O.none()
  const words = yield* step(() => row.innerText())
  return O.some(spaced(words))
})

/** The Result step's heading for the sample, whichever it reads, and the line under it. */
const resultHeading = Effect.fn("journey.takeBack.resultHeading")(function* (
  page: Page
): Effect.fn.Return<{ readonly heading: string; readonly line: string }, StepThrew> {
  const heading = page.getByRole("heading", { name: new RegExp(`${Str.replace(/\./g, "\\.")(sampleFile.name)}$`) })
  const read = yield* step(() => heading.first().innerText())
  const readWhole = yield* step(() => heading.first().locator("xpath=..").innerText())
  const words = spaced(read)
  const whole = spaced(readWhole)
  return { heading: words, line: Str.trim(Str.startsWith(words)(whole) ? Str.substring(words.length)(whole) : whole) }
})

/** The import played to the Result step, then taken back, reading the Items page and Activity around it. */
const played = Effect.fn("journey.takeBack.played")(function* (input: {
  readonly origin: string
  readonly folder: string
}): Effect.fn.Return<
  TookBackSeen,
  StepThrew | JourneyFailed | BrowserMissing,
  Journey | FileSystem.FileSystem | Scope.Scope
> {
  const { fs, pages, page, problems } = yield* opened({ name: "take-back", ...input })
  const imported = yield* play({ page, origin: input.origin, folder: input.folder, problems })
  const importWrong = differences(imported)
  if (A.isReadonlyArrayNonEmpty(importWrong))
    return yield* JourneyFailed.make({
      message: `the import disagreed before the take-back: ${A.join(importWrong, "; ")}`
    })
  const { folder } = input
  const other = yield* step(() => pages.newPage())
  other.on("pageerror", (error) => MutableRef.update(problems, A.append(threwLine(error))))
  yield* step(() => other.goto(input.origin))
  const itemsBefore = yield* itemsLine(other)
  yield* shot({ page: other, folder, name: "05-items-before.png" })

  yield* step(() => page.bringToFront())
  yield* step(() =>
    page.getByRole("button", { name: takeBackWords.button, exact: true }).first().click({ timeout: stepLimit })
  )
  const dialog = page.getByRole("alertdialog", { name: takeBackWords.dialog })
  const confirm = dialog.getByRole("button", { name: /^Take back/ })
  yield* step(() => confirm.waitFor({ timeout: stepLimit }))
  const confirmRead = yield* step(() => confirm.innerText())
  const confirmWords = spaced(confirmRead)
  yield* shot({ page, folder, name: "06-take-back-confirm.png" })
  yield* step(() => confirm.click())
  // Waited for, but not required: a take-back that failed leaves the heading as it was, and the record says so.
  yield* step(() =>
    page.getByRole("heading", { name: takeBackWords.tookBack, exact: true }).waitFor({ timeout: stepLimit })
  ).pipe(Effect.catchTag("StepThrew", () => Effect.void))
  const after = yield* resultHeading(page)
  yield* shot({ page, folder, name: "07-took-back.png" })

  yield* step(() => other.bringToFront())
  yield* step(() => other.reload())
  const itemsAfter = yield* itemsLine(other)
  yield* shot({ page: other, folder, name: "08-items-after.png" })
  const activity = yield* activityRow(other)
  yield* shot({ page: other, folder, name: "09-activity.png" })

  const seen: TookBackSeen = {
    imported,
    itemsBefore,
    confirmWords,
    heading: after.heading,
    headerLine: after.line,
    itemsAfter,
    activity,
    problems: problems.pipe(MutableRef.get, A.drop(imported.problems.length))
  }
  const wrong = takeBackDifferences(seen)
  yield* fs
    .writeFileString(`${folder}/record.json`, tookBackJson({ origin: input.origin, seen, differences: wrong }))
    .pipe(JourneyFailed.mapError())
  yield* fs
    .writeFileString(
      `${folder}/record.txt`,
      `${A.join([...seenLines(imported), ...tookBackLines(seen), ...wrong], "\n")}\n`
    )
    .pipe(JourneyFailed.mapError())
  return seen
})

/**
 * The journey played and judged: what each step showed, one line a step, each disagreement on standard error, and the
 * last line. It exits with 1 when something disagrees and when a step could not be taken.
 *
 * @category commands
 */
export const takeBack = (input: { readonly origin: URL; readonly evidence: string }) =>
  judged({
    name: "take-back",
    ...input,
    played,
    lines: (seen: TookBackSeen) => [...seenLines(seen.imported), ...tookBackLines(seen)],
    differences: takeBackDifferences,
    passed: tookBackPassed,
    differ: tookBackDiffer
  })

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The running local app, on a database that holds no items and has not imported items_messy.csv")
)

const evidence = Flag.String("evidence").pipe(
  Flag.withDescription(
    "The folder for the screenshots and the record, from the repository's root unless it starts with /"
  ),
  Flag.withDefault(".scratch/shots/verify-import/take-back")
)

/**
 * `journey take-back --origin <url> [--evidence <folder>]`.
 *
 * @category commands
 */
export const takeBackCommand = Command.make("take-back", { origin, evidence }, (input) => takeBack(input)).pipe(
  Command.withDescription(
    "Import the messy sample, take it back on the Result step, and check every item it created is gone and the take-back recorded"
  ),
  example({
    words: "--origin http://localhost:1337",
    does: "Imports items_messy.csv in the app running at that address, takes it back and keeps a screenshot of each step"
  })
)
