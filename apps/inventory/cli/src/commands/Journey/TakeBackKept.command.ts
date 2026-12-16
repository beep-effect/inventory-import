/**
 * Prove that an edited item survives a take-back. The local stack belongs to this run and its in-memory
 * inventory disappears when the scope closes, including on failure.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import type { Page } from "playwright-core"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { opened, play, shot } from "./ImportSample.command.ts"
import { differences, sampleFile, seenLines } from "./ImportSample.rules.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { threwLine } from "./Journey.rules.ts"
import { Journey } from "./Journey.service.ts"
import { itemsLine, step, stepLimit } from "./Sample.task.ts"
import { activityRow } from "./TakeBack.command.ts"
import { itemsListed, takeBackWords } from "./TakeBack.rules.ts"
import { lateWords, noBrowser, stoppedWords } from "./TwoReviewers.rules.ts"

const sku = "TJF-4602"
const editedCost = "12.34"
const edit = (page: Page) => page.getByRole("button", { name: "Edit Kraft Pellets", exact: true })
const cost = (page: Page) => page.getByRole("dialog").getByRole("textbox", { name: "Unit cost ($)", exact: true })

const changeCost = Effect.fn("journey.kept.changeCost")(function* (input: {
  readonly page: Page
  readonly origin: string
}): Effect.fn.Return<string, JourneyFailed | StepThrew> {
  const { page, origin } = input
  yield* step(() => page.goto(new URL(`/items?search=${sku}`, origin).href))
  const id = yield* step(() => edit(page).getAttribute("data-edit-item"))
  if (P.isNull(id) || Str.isEmpty(id)) return yield* JourneyFailed.make({ message: `Missing item identity for ${sku}` })
  yield* step(() => edit(page).click())
  const original = yield* step(() => cost(page).inputValue())
  if (original === editedCost) return yield* JourneyFailed.make({ message: "The sample already has the edited cost" })
  yield* step(() => cost(page).fill(editedCost))
  yield* step(() => page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click())
  yield* step(() => page.getByText(`Saved ${sku}`, { exact: true }).waitFor({ timeout: stepLimit }))
  return id
})

const confirm = Effect.fn("journey.kept.confirm")(function* (input: {
  readonly page: Page
  readonly folder: string
}): Effect.fn.Return<void, StepThrew> {
  const { page, folder } = input
  yield* step(() => page.reload())
  yield* step(() => page.getByRole("button", { name: takeBackWords.button, exact: true }).click({ timeout: stepLimit }))
  const dialog = page.getByRole("alertdialog", { name: takeBackWords.dialog })
  yield* step(() => dialog.getByText("It keeps the item someone changed since:").waitFor())
  yield* step(() => dialog.getByText(sku, { exact: true }).waitFor())
  const button = dialog.getByRole("button", { name: "Take back 154 items", exact: true })
  yield* step(() => dialog.screenshot({ path: `${folder}/05-keep-confirm.png`, animations: "disabled" }))
  yield* step(() => button.click())
  yield* step(() =>
    page.getByRole("heading", { name: `Took back ${sampleFile.name}`, exact: true }).waitFor({ timeout: stepLimit })
  )
  yield* step(() => page.getByText("Kept 1 item that was changed after the import", { exact: true }).waitFor())
  yield* step(() => page.getByRole("listitem").filter({ hasText: sku }).first().waitFor())
  yield* shot({ page, folder, name: "06-kept.png" })
})

const checkStored = Effect.fn("journey.kept.checkStored")(function* (input: {
  readonly page: Page
  readonly folder: string
  readonly origin: string
  readonly id: string
}): Effect.fn.Return<string, StepThrew | JourneyFailed> {
  const { page, folder, origin, id } = input
  yield* step(() => page.goto(origin))
  const after = yield* itemsLine({ page, expected: 1 })
  if (!O.contains(itemsListed(after), 1))
    return yield* JourneyFailed.make({ message: `Expected one item, saw ${after}` })
  yield* step(() => page.reload())
  const storedId = yield* step(() => edit(page).getAttribute("data-edit-item"))
  if (storedId !== id) return yield* JourneyFailed.make({ message: `The surviving item is not the original ${sku}` })
  yield* step(() => edit(page).click())
  const stored = yield* step(() => cost(page).inputValue())
  if (stored !== editedCost)
    return yield* JourneyFailed.make({ message: `Expected ${editedCost} for ${sku}, read ${stored}` })
  yield* step(() =>
    page.getByRole("dialog").screenshot({ path: `${folder}/07-stored-cost.png`, animations: "disabled" })
  )
  yield* step(() => page.keyboard.press("Escape"))
  const row = yield* activityRow({ page, rowWords: takeBackWords.activity, name: sampleFile.name })
  if (O.isNone(row) || !Str.includes("removed 154 items, kept 1 that had changed since")(row.value))
    return yield* JourneyFailed.make({ message: `Unexpected Activity: ${O.getOrElse(row, () => "missing")}` })
  yield* shot({ page, folder, name: "08-activity.png" })
  return row.value
})

/**
 * Allocate a permanent evidence directory for this invocation, including partial runs.
 *
 * @category programs
 */
export const keptEvidence = Effect.fn("journey.kept.evidence")(function* (
  directory: string
): Effect.fn.Return<string, JourneyFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory(directory, { recursive: true }).pipe(JourneyFailed.mapError())
  return yield* fs.makeTempDirectory({ directory, prefix: "run-" }).pipe(JourneyFailed.mapError())
})

const run = Effect.gen(function* () {
  const journey = yield* Journey
  yield* journey.browser
  const origin = yield* journey.servedCatalog
  const app = yield* App
  const folder = yield* keptEvidence(app.file("..", "..", ".scratch/shots/verify-import/take-back-kept"))
  const { page, pages, problems, fs } = yield* opened({ name: "take-back-kept", origin, folder, gate: O.none() })
  const imported = yield* play({ page, folder, origin, problems })
  const wrong = differences(imported)
  if (A.isReadonlyArrayNonEmpty(wrong)) return yield* JourneyFailed.make({ message: A.join(wrong, ", ") })
  const other = yield* step(() => pages.newPage())
  other.on("pageerror", (error) => MutableRef.update(problems, A.append(threwLine(error))))
  yield* step(() => other.goto(origin))
  const before = yield* itemsLine({ page: other, expected: 155 })
  if (!O.contains(itemsListed(before), 155))
    return yield* JourneyFailed.make({ message: `Expected 155 items, saw ${before}` })
  const id = yield* changeCost({ page: other, origin })
  yield* step(() => page.bringToFront())
  yield* confirm({ page, folder })
  yield* step(() => other.bringToFront())
  const row = yield* checkStored({ page: other, origin, folder, id })
  const errors = MutableRef.get(problems)
  if (A.isReadonlyArrayNonEmpty(errors)) return yield* JourneyFailed.make({ message: A.join(errors, ", ") })
  const record = A.join(
    [...seenLines(imported), `Items: ${before} → 1 item, ${sku} at ${editedCost}`, `Activity: ${row}`],
    "\n"
  )
  yield* fs.writeFileString(`${folder}/record.txt`, `${record}\n`).pipe(JourneyFailed.mapError())
  yield* Console.log(record)
  yield* Console.log(`take-back-kept PASS  removed 154 items and kept ${sku} at ${editedCost}`)
})

const failed = (words: string) => Effect.fail(CommandFailed.make({ message: `take-back-kept FAIL  ${words}` }))

/**
 * Verify a changed item on a new, disposable Dev stack.
 *
 * @category commands
 */
export const takeBackKeptCommand = Command.make("take-back-kept", {}, () =>
  Effect.scoped(run).pipe(
    Effect.catchTags({
      BrowserMissing: (error) => failed(noBrowser(error.places)),
      StepThrew: (error) => failed(Formatter.format(error.thrown)),
      JourneyFailed: (error) => failed(error.message),
      ServerStopped: (error) => error.pipe(stoppedWords, failed),
      ServerLate: (error) => error.pipe(lateWords, failed)
    })
  )
).pipe(
  Command.withDescription(
    "Edit one imported item and verify that taking back the import preserves its identity and cost"
  ),
  example({ words: "", does: "Checks the kept item and Activity on a disposable local stack" })
)
