/**
 * Exercise the real sample journeys on a single disposable catalog, after a read from each document of its API
 * reference, which would otherwise start a site of its own. A separate browser checks the stored inventory and a
 * surviving item independently of the screens that performed the writes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import type { Page } from "playwright-core"

import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"
import { readReferences } from "./ApiReference.command.ts"
import { importSample, runEvidence, shot } from "./ImportSample.command.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { Journey, journeyFailures, withinLimit } from "./Journey.service.ts"
import { itemsLine, step } from "./Sample.task.ts"
import { takeBack } from "./TakeBack.command.ts"
import { itemsListed } from "./TakeBack.rules.ts"

const inventory = Effect.fn("journey.series.inventory")(function* (input: {
  readonly page: Page
  readonly origin: URL
  readonly folder: string
  readonly name: string
  readonly expected: number
}): Effect.fn.Return<void, StepThrew | JourneyFailed> {
  const { page, origin, folder, name, expected } = input
  yield* step(() => page.goto(origin.href))
  const line = yield* itemsLine({ page, expected })
  yield* shot({ page, folder, name: `${name}.png` })
  if (!O.contains(itemsListed(line), expected))
    return yield* JourneyFailed.make({ message: `${name} expected ${expected} items, saw ${line}` })
  yield* Console.log(`${name}  ${line}`)
})

const originalItem = Effect.fn("journey.series.originalItem")(function* (input: {
  readonly page: Page
  readonly origin: URL
}): Effect.fn.Return<string, StepThrew | JourneyFailed> {
  const { page, origin } = input
  yield* step(() => page.goto(new URL("/items?search=TJF-4602", origin).href))
  yield* step(() => page.reload())
  const id = yield* step(() =>
    page.getByRole("button", { name: "Edit Kraft Pellets", exact: true }).getAttribute("data-edit-item")
  )
  if (P.isNull(id) || Str.isEmpty(id)) return yield* JourneyFailed.make({ message: "Missing original item TJF-4602" })
  return id
})

const evidenceFolder = Effect.fn("journey.series.evidenceFolder")(function* (
  directory: string
): Effect.fn.Return<string, JourneyFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const runs = yield* fs.readDirectory(directory).pipe(JourneyFailed.mapError())
  const run = A.head(runs)
  if (O.isNone(run) || A.length(runs) !== 1 || !Str.startsWith("run-")(run.value))
    return yield* JourneyFailed.make({ message: `Expected one evidence run in ${directory}` })
  return `${directory}/${run.value}`
})

/** Fails unless an import left its one run, with the file it uploaded and both records. */
const uploadEvidence = Effect.fn("journey.series.uploadEvidence")(function* (
  directory: string
): Effect.fn.Return<void, JourneyFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const folder = yield* evidenceFolder(directory)
  const files = yield* fs.readDirectory(folder).pipe(JourneyFailed.mapError())
  const uploads = A.filter(files, (file) => Str.endsWith(".csv")(file))
  if (A.length(uploads) !== 1 || !A.contains(files, "record.json") || !A.contains(files, "record.txt"))
    return yield* JourneyFailed.make({ message: `Incomplete upload evidence in ${directory}` })
})

const run = Effect.gen(function* () {
  const journey = yield* Journey
  const executable = yield* journey.browser
  const address = yield* journey.servedCatalog
  const origin = new URL(address)
  const browser = yield* journey.launched(executable)
  // Held to the end: a reference that fails says nothing of the imports, so one run answers for both.
  const references = yield* Effect.exit(readReferences({ origin: address, browser }))
  if (Exit.isFailure(references)) {
    yield* Console.error(
      `import-series  The API reference failed; the imports go on.\n${Cause.pretty(references.cause)}`
    )
  }
  const page = yield* step(() => browser.newPage())
  const app = yield* App
  const folder = yield* runEvidence(app.file("..", "..", ".scratch/shots/verify-import/import-series"))
  const observer = { page, origin, folder }
  const site = { origin, gate: O.none() }
  yield* inventory({ ...observer, name: "00-empty", expected: 0 })
  yield* importSample({ ...site, evidence: `${folder}/original`, repeatable: false })
  yield* inventory({ ...observer, name: "01-original", expected: 155 })
  yield* evidenceFolder(`${folder}/original`)
  const id = yield* originalItem(observer)
  const repeat = `${folder}/repeat`
  yield* importSample({ ...site, evidence: repeat, repeatable: true })
  yield* inventory({ ...observer, name: "02-repeat", expected: 310 })
  yield* uploadEvidence(repeat)
  // The take-back imports a copy of its own first, which is the second repeat.
  const evidence = `${folder}/take-back`
  yield* takeBack({ ...site, evidence, cutOff: false })
  yield* uploadEvidence(evidence)
  yield* inventory({ ...observer, name: "03-after-take-back", expected: 310 })
  const surviving = yield* originalItem(observer)
  if (surviving !== id) return yield* JourneyFailed.make({ message: "The original TJF-4602 changed identity" })
  yield* references
  yield* Console.log(`import-series PASS  0 → 155 → 310 → 465 → 310, TJF-4602 preserved. Evidence in ${folder}`)
})

/**
 * Run the full import sequence on a fresh in-memory site and close it on every exit.
 *
 * @category commands
 */
export const importSeriesCommand = Command.make("import-series", {}, () =>
  withinLimit({ name: "import-series", play: run }).pipe(
    Effect.catchTags(journeyFailures({ name: "import-series", stepMessage: () => "The inventory observation failed" }))
  )
).pipe(
  Command.withDescription(
    "Send a read from each API reference document, then repeat sample imports and verify the surviving inventory after take-back"
  ),
  example({ words: "", does: "Runs the sequence against one disposable Dev stack" })
)
