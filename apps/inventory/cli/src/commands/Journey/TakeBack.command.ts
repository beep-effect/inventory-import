/**
 * Imports the messy sample on an already running local app as `journey import-sample` does, then takes it back on the
 * Result step as a person does. It reads the Items page before and after, the take-back's confirm, the Result step
 * after it and the Activity line, keeps a screenshot of each and a record of what it read in the evidence folder, and
 * fails when an item the import created is still listed or the take-back is not recorded with what it removed. With
 * `--cut-off` the take-back's request is cut off mid-walk, after the catalog's model took the import back and before
 * D1's write, and the Result step is opened again: it must finish the take-back and say it was interrupted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserContext, Page } from "playwright-core"

import { $I } from "../../../../src/internal/identity.ts"
import { examples } from "../../Door.data.ts"
import type { PreviewGate } from "./ImportSample.command.ts"
import { gateOf, judged, opened, play, preview, shot, step, stepLimit } from "./ImportSample.command.ts"
import { differences, sampleFile, seenLines, spaced } from "./ImportSample.rules.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { threwLine } from "./Journey.rules.ts"
import type { Journey } from "./Journey.service.ts"
import type { TookBackSeen } from "./TakeBack.rules.ts"
import {
  activityWords,
  itemsListed,
  takeBackDifferences,
  takeBackWords,
  tookBackDiffer,
  tookBackJson,
  tookBackLines,
  tookBackPassed
} from "./TakeBack.rules.ts"
import { prepareSample, recoverySite } from "./TakeBackSample.task.ts"

/** How long the Activity page has to show the take-back's line before the journey says it shows none. */
const activityLimit = 15_000

/**
 * How long the take-back's request runs before `--cut-off` hangs up: past the model's write (a second or so into a
 * first take-back) and before D1's, which waits for the model's walk.
 */
const cutOffAfter = 3_000

/** How many times, two seconds apart, the Result step is opened again after the cut before the journey judges it. */
const reloadsAfterCut = 15

/** The Result step's heading for the sample, whichever it reads, and the line under it. */
const resultHeading = Effect.fn("journey.takeBack.resultHeading")(function* ({
  page,
  name
}: {
  readonly page: Page
  readonly name: string
}): Effect.fn.Return<{ readonly heading: string; readonly line: string }, StepThrew> {
  const heading = page.getByRole("heading", { name: new RegExp(`${Str.replace(/\./g, "\\.")(name)}$`) })
  // A reloaded Result step on a deployed preview takes longer than a read's own wait to show its heading.
  yield* step(() => heading.first().waitFor({ timeout: stepLimit }))
  const read = yield* step(() => heading.first().innerText())
  const readWhole = yield* step(() => heading.first().locator("xpath=..").innerText())
  const words = spaced(read)
  const whole = spaced(readWhole)
  return { heading: words, line: Str.trim(Str.startsWith(words)(whole) ? Str.substring(words.length)(whole) : whole) }
})

/** The part of an import's view the cut-off take-back sends back: the last change the screen had read. */
class PressSeen extends S.Opaque<PressSeen, { readonly brand: unique symbol }>()(
  S.Struct({
    press: S.Struct({
      seen: S.Int.pipe(S.annotateKey({ description: "The last change of the import the screen had read" }))
    }).pipe(S.annotateKey({ description: "What the Result step's press sends with a take-back" }))
  }).pipe($I.annotate("PressSeen", { description: "The part of an import's view a take-back is sent with" }))
) {}

export declare namespace PressSeen {
  /**
   * The view's part as the API sends it.
   *
   * @category models
   */
  export interface Encoded {
    readonly press: { readonly seen: number }
  }
}

/**
 * The take-back sent as the Result step sends it, from the signed-in page, by a client that hangs up after `limit` ms:
 * when the catalog's model has taken the import back by then and is still walking its items, D1's write never runs.
 * Both requests carry `headers`, the preview's Access token when there is one. What the request read: its failure
 * (the cut), or the status it was answered with inside the limit.
 */
const cutOffTakeBack = Effect.fn("journey.takeBack.cutOffTakeBack")(function* (input: {
  readonly page: Page
  readonly origin: string
  readonly headers: R.ReadonlyRecord<string, string>
  readonly limit: number
}): Effect.fn.Return<{ readonly cut: boolean; readonly words: string }, StepThrew | JourneyFailed> {
  const { page, origin, headers, limit } = input
  const id = new URL(page.url()).searchParams.get("import")
  if (P.isNull(id)) return yield* JourneyFailed.make({ message: "the Result step's address names no import" })
  const got = yield* step(() => page.request.get(`${origin}/api/v1/imports/${id}`, { headers, maxRedirects: 0 }))
  const view: unknown = yield* step(() => got.json())
  const { press } = yield* S.decodeUnknownEffect(PressSeen)(view).pipe(JourneyFailed.mapError())
  const commandId = yield* Effect.sync(() => SecureRandom.uuidV4Unsafe())
  return yield* step(() =>
    page.request.post(`${origin}/api/v1/imports/${id}/take-back`, {
      data: { seen: press.seen, commandId },
      headers: R.set(headers, "origin", origin),
      maxRedirects: 0,
      timeout: limit
    })
  ).pipe(
    Effect.map((answered) => ({ cut: false, words: `answered HTTP ${answered.status()}` })),
    Effect.catchTag("StepThrew", ({ thrown }) =>
      Effect.succeed({
        cut: true,
        words: Str.includes("Timeout")(Formatter.format(thrown)) ? "cut off" : Formatter.format(thrown)
      })
    )
  )
})

/**
 * The take-back cut off after `cutOffAfter`, then the Result step opened again every two seconds until it reads the
 * import taken back, at most `reloadsAfterCut` times: the read that finishes a cut-off take-back finds it only once the
 * model's view of the import has caught up with its write, a few seconds on. One line a reload, as the record keeps it.
 */
const cutThenReload = Effect.fn("journey.takeBack.cutThenReload")(function* (input: {
  readonly name: string
  readonly page: Page
  readonly origin: string
  readonly headers: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<ReadonlyArray<string>, StepThrew | JourneyFailed> {
  const sent = yield* cutOffTakeBack({ ...input, limit: cutOffAfter })
  let read: ReadonlyArray<string> = []
  for (const reload of A.range(1, reloadsAfterCut)) {
    yield* step(() => input.page.waitForTimeout(2_000))
    yield* step(() => input.page.reload())
    const { heading } = yield* resultHeading(input)
    read = A.append(read, `${cutOffAfter} ms: ${sent.words}, then reload ${reload} read "${heading}"`)
    if (heading === `Took back ${input.name}`) return read
  }
  return read
})

/**
 * Open the second tab in the same browser session and collect its page errors alongside the import's.
 *
 * @category programs
 */
export const openItemsTab = Effect.fn("journey.takeBack.openItemsTab")(function* (input: {
  readonly pages: BrowserContext
  readonly problems: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly origin: string
}): Effect.fn.Return<Page, StepThrew> {
  const { pages, problems, origin } = input
  const other = yield* step(() => pages.newPage())
  other.on("pageerror", (error) => MutableRef.update(problems, A.append(threwLine(error))))
  yield* step(() => other.goto(origin))
  return other
})

/**
 * Reload the separate Items tab while the import’s items arrive or leave.
 *
 * @category programs
 */
export const itemsLine = Effect.fn("journey.takeBack.itemsLine")(function* (input: {
  readonly page: Page
  readonly expected?: number
}): Effect.fn.Return<string, StepThrew> {
  const { page, expected } = input
  yield* step(() => page.getByRole("link", { name: "Items", exact: true }).first().click())
  const line = page.getByText(/^(\d[\d,]* items?\b|No items yet)/).first()
  const read = Effect.fnUntraced(function* (): Effect.fn.Return<string, StepThrew> {
    yield* step(() => line.waitFor({ timeout: stepLimit }))
    return yield* step(() => line.innerText()).pipe(Effect.map(spaced))
  })
  return yield* settledItems({ expected, read: read(), reload: step(() => page.reload()).pipe(Effect.asVoid) })
})

/**
 * Follow the Items count across reloads and keep the last observation for the verdict even on timeout.
 *
 * @category programs
 */
export const settledItems = Effect.fn("journey.takeBack.settledItems")(function* (input: {
  readonly expected: number | undefined
  readonly read: Effect.Effect<string, StepThrew>
  readonly reload: Effect.Effect<void, StepThrew>
}): Effect.fn.Return<string, StepThrew> {
  const start = yield* Clock.currentTimeMillis
  let words = yield* input.read
  const expected = input.expected
  if (expected === undefined) return words
  let observations = [words]
  for (let attempt = 0; attempt < 15; attempt++) {
    if (O.contains(itemsListed(words), expected)) break
    yield* Effect.sleep("2 seconds")
    yield* input.reload
    words = yield* input.read
    observations = [...observations, words]
  }
  const elapsed = (yield* Clock.currentTimeMillis) - start
  yield* Console.log(
    `Items: expected ${expected}, ${A.length(observations) - 1} reloads in ${elapsed} ms: ${A.join(observations, " → ")}`
  )
  return words
})

const baselineOn = (page: Page) =>
  Effect.fnUntraced(function* (expected?: number): Effect.fn.Return<number, StepThrew | JourneyFailed> {
    const initial = yield* itemsLine({ page, ...(expected === undefined ? {} : { expected }) })
    const count = itemsListed(initial)
    if (O.isNone(count)) return yield* JourneyFailed.make({ message: `Could not read initial inventory: ${initial}` })
    if (expected !== undefined && count.value !== expected)
      return yield* JourneyFailed.make({ message: `After recovery, expected ${expected} items but read ${initial}` })
    return count.value
  })

/**
 * Open Activity and read this file’s take-back row if it appears in time.
 *
 * @category programs
 */
export const activityRow = Effect.fn("journey.takeBack.activityRow")(function* ({
  page,
  rowWords,
  name
}: {
  readonly page: Page
  readonly rowWords: string
  readonly name: string
}): Effect.fn.Return<O.Option<string>, StepThrew> {
  yield* step(() => page.getByRole("link", { name: "Activity", exact: true }).first().click())
  // The page opens on the review's decisions; the take-back is in its audit trail, "Events".
  yield* step(() =>
    page
      .getByRole("button", { name: /^Events\b/ })
      .first()
      .click({ timeout: stepLimit })
  )
  const row = page
    .getByRole("row")
    .filter({ hasText: rowWords })
    .filter({ hasText: `${name}: removed ` })
  const shown = yield* step(() => row.waitFor({ timeout: activityLimit })).pipe(
    Effect.as(true),
    Effect.catchTag("StepThrew", () => Effect.succeed(false))
  )
  if (!shown) return O.none()
  const words = yield* step(() => row.innerText())
  return O.some(spaced(words))
})

/** The Result step's notice that a take-back was interrupted and has now finished, if it shows one. */
const interruptedNotice = Effect.fn("journey.takeBack.interruptedNotice")(function* (
  page: Page
): Effect.fn.Return<O.Option<string>, StepThrew> {
  const notice = page.getByText(takeBackWords.interrupted).first()
  const shown = yield* step(() => notice.count())
  if (shown === 0) return O.none()
  const words = yield* step(() => notice.innerText())
  return O.some(spaced(words))
})

/**
 * The import played to the Result step, then taken back, reading the Items page and Activity around it; with `cutOff`,
 * the take-back's request cut off mid-walk and the Result step opened again.
 */
const played = Effect.fn("journey.takeBack.played")(function* (input: {
  readonly origin: string
  readonly folder: string
  readonly gate: O.Option<PreviewGate>
  readonly cutOff: boolean
  readonly samplePath: string
}): Effect.fn.Return<
  TookBackSeen,
  StepThrew | JourneyFailed | BrowserMissing,
  Journey | FileSystem.FileSystem | Scope.Scope
> {
  const { fs, pages, page, problems, headers, folder } = yield* opened({
    name: "take-back",
    origin: input.origin,
    folder: input.folder,
    gate: input.gate
  })
  yield* step(() => page.goto(input.origin))
  yield* step(() => page.getByText(sampleFile.firstScreen).first().waitFor({ timeout: stepLimit }))
  const upload = yield* prepareSample({
    ...recoverySite({ ...input, page, headers, folder }),
    evidenceRoot: input.folder,
    samplePath: input.samplePath,
    readBaseline: baselineOn(page)
  })
  const imported = yield* play({ page, origin: input.origin, folder, problems, upload })
  const importWrong = differences(imported)
  if (A.isReadonlyArrayNonEmpty(importWrong))
    return yield* JourneyFailed.make({
      message: `the import disagreed before the take-back: ${A.join(importWrong, "; ")}`
    })
  const other = yield* openItemsTab({ pages, problems, origin: input.origin })
  const itemsBefore = yield* itemsLine({ page: other, expected: upload.baseline + upload.expected })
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
  let cuts: ReadonlyArray<string> = []
  if (input.cutOff) {
    // The dialog is closed and the take-back sent as it sends it, by a client that hangs up mid-walk: the model takes
    // the import back and D1 still holds every item. Then the Result step is opened again, as a person reloading.
    yield* step(() => page.keyboard.press("Escape"))
    cuts = yield* cutThenReload({ page, origin: input.origin, headers, name: upload.name })
  } else {
    yield* step(() => confirm.click())
  }
  // Waited for, but not required: a take-back that failed leaves the heading as it was, and the record says so.
  yield* step(() =>
    page.getByRole("heading", { name: `Took back ${upload.name}`, exact: true }).waitFor({ timeout: stepLimit })
  ).pipe(Effect.catchTag("StepThrew", () => Effect.void))
  const after = yield* resultHeading({ page, name: upload.name })
  const notice = yield* interruptedNotice(page)
  yield* shot({ page, folder, name: "07-took-back.png" })

  yield* step(() => other.bringToFront())
  yield* step(() => other.reload())
  const itemsAfter = yield* itemsLine({ page: other, expected: upload.baseline })
  yield* shot({ page: other, folder, name: "08-items-after.png" })
  const activity = yield* activityRow({ page: other, rowWords: activityWords(input.cutOff), name: upload.name })
  yield* shot({ page: other, folder, name: "09-activity.png" })

  const seen: TookBackSeen = {
    imported,
    baseline: upload.baseline,
    fileName: upload.name,
    cutOff: input.cutOff,
    cuts,
    itemsBefore,
    confirmWords,
    heading: after.heading,
    headerLine: after.line,
    notice,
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
  if (A.isReadonlyArrayEmpty(wrong)) yield* upload.finished
  return seen
})

/**
 * The journey played and judged: what each step showed, one line a step, each disagreement on standard error, and the
 * last line. It exits with 1 when something disagrees and when a step could not be taken.
 *
 * @category commands
 */
export const takeBack = (input: {
  readonly origin: URL
  readonly evidence: string
  readonly gate: O.Option<PreviewGate>
  readonly cutOff: boolean
}) =>
  judged({
    name: "take-back",
    ...input,
    played: (run) => played({ ...run, cutOff: input.cutOff }),
    lines: (seen: TookBackSeen) => [...seenLines(seen.imported), ...tookBackLines(seen)],
    differences: takeBackDifferences,
    passed: tookBackPassed,
    differ: tookBackDiffer
  })

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The running app, local or a preview. Reuse the same evidence folder when retrying a failed run")
)

const cutOff = Flag.Boolean("cut-off").pipe(
  Flag.withDescription(
    "Cut the take-back's request off mid-walk, after the catalog's model took the import back and before D1's write, then open the Result step again"
  ),
  Flag.withDefault(false)
)

const evidence = Flag.String("evidence").pipe(
  Flag.withDescription(
    "The folder for the screenshots and the record, from the repository's root unless it starts with /"
  ),
  Flag.withDefault(".scratch/shots/verify-import/take-back")
)

/**
 * `journey take-back --origin <url> [--cut-off] [--preview] [--evidence <folder>]`.
 *
 * @category commands
 */
export const takeBackCommand = Command.make("take-back", { origin, cutOff, evidence, preview }, (input) =>
  gateOf(input).pipe(Effect.flatMap((gate) => takeBack({ ...input, gate })))
).pipe(
  Command.withDescription(
    "Import the messy sample, take it back on the Result step, and check every item it created is gone and the take-back recorded"
  ),
  examples([
    {
      words: "--origin http://localhost:1337",
      does: "Imports a uniquely named copy of items_messy.csv, takes it back and keeps a screenshot of each step"
    },
    {
      words: "--origin http://localhost:1337 --cut-off",
      does: "Cuts the take-back's request off mid-walk, opens the Result step again, and checks it finished the take-back and said so"
    },
    {
      words: "--origin https://inventory-website-pr-1234-<suffix>.elpresidank.workers.dev --cut-off --preview",
      does: "Does the same on a pull request's preview, through its Access with the agents' token, signed in as Dana"
    }
  ])
)
