/**
 * What a person does and reads in the journey of the inventory feed: a stored item imported or changed at the site,
 * and the offline review that compares a file with the browser's copy.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserContext, Page, Response } from "playwright-core"

import { feedPaths } from "../../../../src/server/ComparisonFeed.data.ts"
import { captureFailure } from "./Evidence.task.ts"
import { sampleFile } from "./ImportSample.rules.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { ensure, observe } from "./OfflineProbe.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { press, visible } from "./OfflineScreens.task.ts"
import { step, stepLimit } from "./Sample.task.ts"

type Failure = JourneyFailed | StepThrew

/** A browser learns of a change at the end of its long poll, and may wait a round more to compare. */
const feedLimit = 2 * stepLimit

/** An item of the clean sample as the site shows it. */
interface SampleItem {
  readonly sku: string
  readonly name: string
}

/**
 * The item whose stored cost differs from the file's.
 *
 * @category constants
 */
export const insert: SampleItem & { readonly cost: string } = {
  sku: "SHH-9574",
  name: "Oak Foam Insert",
  cost: "12.33"
}

/**
 * The item stored as the file has it.
 *
 * @category constants
 */
export const label: SampleItem = { sku: "GZN-1338", name: "Poly Label Roll" }

/**
 * Open the profile with its network on, and keep a picture if a later step fails.
 *
 * @category programs
 */
export const connected = (run: Rehearsal) =>
  Effect.fnUntraced(function* (profile: Profile): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const session = yield* profile.open(false)
    yield* observe(session.context)
    // Several of these pages are open at once, so each has a picture of its own.
    yield* captureFailure({ page: session.page, folder: run.folder, picture: "failure-" + SecureRandom.uuidV4Unsafe() })
    return session
  })

/** The sample's heading and its one line for `sku`, at another cost when one is given. */
const oneLine = (input: { readonly csv: string; readonly sku: string; readonly cost: O.Option<string> }) => {
  const lines = Str.split("\n")(input.csv)
  return O.all({ heading: A.head(lines), line: A.findFirst(lines, Str.startsWith(input.sku + ",")) }).pipe(
    O.map(({ heading, line }) => {
      const priced = input.cost.pipe(
        O.match({
          onNone: () => line,
          onSome: (cost) => Str.replace(`,${insert.cost},`, `,${cost},`)(line)
        })
      )
      return `${heading}\n${priced}\n`
    })
  )
}

/**
 * Import one line of the clean sample as the signed-in member, from the first screen to the Result step.
 *
 * @category programs
 */
export const importOne = (run: Rehearsal) => (page: Page) =>
  Effect.fnUntraced(function* (input: {
    readonly name: string
    readonly sku: string
    readonly cost: O.Option<string>
  }): Effect.fn.Return<void, Failure, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const csv = yield* fs.readFileString(run.clean).pipe(JourneyFailed.mapError())
    const text = oneLine({ csv, sku: input.sku, cost: input.cost })
    if (O.isNone(text)) return yield* JourneyFailed.make({ message: `The clean sample has no line for ${input.sku}.` })
    yield* ensure("The one-line file does not hold the cost the drill needs.")(
      input.cost.pipe(O.match({ onNone: () => true, onSome: (cost) => Str.includes(`,${cost},`)(text.value) }))
    )
    const folder = `${run.folder}/${input.name}`
    const file = `${input.name}.csv`
    const path = `${folder}/${file}`
    yield* fs.makeDirectory(folder, { recursive: true }).pipe(JourneyFailed.mapError())
    yield* fs.writeFileString(path, text.value).pipe(JourneyFailed.mapError())
    yield* step(() => page.goto(run.origin))
    yield* step(() => page.getByText(sampleFile.firstScreen).first().waitFor({ timeout: stepLimit }))
    yield* step(() => page.locator("input[type=file]").first().setInputFiles(path))
    yield* visible(page)("Review " + file)
    // Nothing is held back in this file, so the press itself imports it: no dialog asks again.
    yield* press(page)("Import 1 item")
    yield* visible(page)("Imported " + file)
    yield* visible(page)("Imported 1 = 1 row in " + file)
    yield* run.mark(`Imported ${file}`)
  })

/**
 * Change the stored cost of an item from the Items page, as the signed-in member.
 *
 * @category programs
 */
export const changeCost = (run: Rehearsal) => (page: Page) =>
  Effect.fnUntraced(function* (cost: string): Effect.fn.Return<void, Failure> {
    yield* step(() => page.goto(new URL(`/items?search=${insert.sku}`, run.origin).href))
    yield* press(page)("Edit " + insert.name)
    const dialog = page.getByRole("dialog")
    yield* step(() => dialog.getByRole("textbox", { name: "Unit cost ($)", exact: true }).fill(cost))
    yield* step(() => dialog.getByRole("button", { name: "Save", exact: true }).click())
    yield* step(() => page.getByText("Saved " + insert.sku, { exact: true }).waitFor())
    yield* run.mark(`Stored ${insert.sku} at ${cost}`)
  })

const seen = (page: Page) => (text: string) => step(() => page.getByText(text).first().waitFor({ timeout: feedLimit }))

/** The row of the item whose cost differs. */
const insertRow = (page: Page) =>
  page.getByRole("row").filter({ has: page.getByLabel("Quantity on hand for " + insert.sku, { exact: true }) })

/** Waits until exactly `count` rows wait for the check of the inventory. */
const awaiting = (page: Page) =>
  Effect.fnUntraced(function* (count: number): Effect.fn.Return<void, Failure> {
    const labels = page.getByText("Inventory check pending", { exact: true })
    if (count > 0) yield* step(() => labels.nth(count - 1).waitFor({ timeout: feedLimit }))
    yield* step(() => labels.nth(count).waitFor({ state: "hidden", timeout: feedLimit }))
    const now = yield* step(() => labels.count())
    yield* ensure(`Expected ${count} rows to wait for the inventory check and saw ${now}.`)(now === count)
  })

/**
 * Wait for all five counts of the 25 rows and the number that wait for the inventory check.
 *
 * @category programs
 */
export const compared = (page: Page) =>
  Effect.fnUntraced(function* (expected: {
    readonly ready: number
    readonly decide: number
    readonly already: number
    readonly pending: number
  }): Effect.fn.Return<void, Failure> {
    const { ready, decide, already, pending } = expected
    yield* seen(page)(
      `Ready ${ready} · Needs a decision ${decide} · Cannot import 0 · Left out 0 · Already there ${already}`
    )
    yield* awaiting(page)(pending)
    const rows = yield* step(() => page.locator('input[aria-label^="Quantity on hand for "]').count())
    yield* ensure("The review lost a row.")(rows === 25 && ready + decide + already === 25)
  })

/**
 * Whether the row of the item whose cost differs is among those that wait for the inventory check.
 *
 * @category programs
 */
export const insertWaits = (page: Page) =>
  step(() => insertRow(page).getByText("Inventory check pending", { exact: true }).count()).pipe(
    Effect.map((labels) => labels === 1)
  )

/**
 * Wait until the item's row names the file's cost and the stored one, and give the row's words.
 *
 * @category programs
 */
export const costsShown = (page: Page) =>
  Effect.fnUntraced(function* (stored: string): Effect.fn.Return<string, Failure> {
    const row = insertRow(page).filter({ hasText: "$" + stored })
    yield* step(() => row.waitFor({ timeout: feedLimit }))
    const words = yield* step(() => row.innerText())
    yield* ensure("The row does not show the file's cost beside the stored one.")(
      Str.includes("$" + insert.cost)(words) && Str.includes("$" + stored)(words)
    )
    return Str.replace(/\s+/g, " ")(words)
  })

/**
 * Wait until the inventory was last verified after `since`, and give that time as the page holds it.
 *
 * @category programs
 */
export const verifiedAfter = (page: Page) =>
  Effect.fnUntraced(function* (since: string): Effect.fn.Return<string, Failure> {
    const found = yield* step(() =>
      page.waitForFunction(
        (before) => {
          for (const time of document.querySelectorAll("time"))
            if (/Inventory last verified/.test(time.parentElement?.textContent ?? "") && time.dateTime > before)
              return time.dateTime
          return ""
        },
        since,
        { timeout: feedLimit }
      )
    )
    return yield* step(() => found.jsonValue())
  })

/**
 * Require that the time the screen gives for the last check lies before `moment`, and give it.
 *
 * **Details**
 *
 * The page moves that time on each time it finds an unchanged copy complete again. So a time read before a change is
 * stored may be passed honestly. One that lies after the change may not.
 *
 * @category programs
 */
export const verifiedBefore = (page: Page) =>
  Effect.fnUntraced(function* (moment: number): Effect.fn.Return<string, Failure> {
    const time = yield* verifiedAfter(page)("")
    yield* ensure("The inventory counts as verified after a change that the copy does not hold.")(
      Date.parse(time) < moment
    )
    return time
  })

/**
 * Require that the screen still gives `since` as the time the inventory was last verified.
 *
 * @category programs
 */
export const stillVerifiedAt = (page: Page) =>
  Effect.fnUntraced(function* (since: string): Effect.fn.Return<void, Failure> {
    const now = yield* verifiedAfter(page)("")
    yield* ensure("The verified time moved although the copy was not verified again.")(now === since)
  })

/**
 * Require the unsent quantity and its one pending action.
 *
 * @category programs
 */
export const editKept = (page: Page) =>
  Effect.fnUntraced(function* (value: string): Effect.fn.Return<void, Failure> {
    yield* seen(page)("Saved on this device · Pending actions 1")
    const now = yield* step(() => page.getByLabel("Quantity on hand for " + insert.sku, { exact: true }).inputValue())
    yield* ensure("The unsent edit was lost.")(now === value)
  })

/**
 * How the site answered one browser's reads of the copy.
 *
 * @category models
 */
export interface ShapeAnswers {
  /** Reads from the start of a Shape. */
  readonly fresh: number
  /** Reads refused because the place belongs to a Shape that is gone. */
  readonly refetch: number
}

/**
 * Count the answers to this browser's reads of the copy from now on. No address or body is kept.
 *
 * @category programs
 */
export const shapeAnswers = (context: BrowserContext): Effect.Effect<Effect.Effect<ShapeAnswers>> =>
  Effect.sync(() => {
    const counted = { fresh: 0, refetch: 0 }
    context.on("response", (response: Response) => {
      const url = new URL(response.url())
      if (url.pathname !== feedPaths.shape) return
      if (response.status() === 409) counted.refetch++
      if (response.ok() && url.searchParams.get("offset") === "-1") counted.fresh++
    })
    return Effect.sync(() => ({ ...counted }))
  })

/**
 * Wait until the browser's reads of the copy satisfy `enough`.
 *
 * @category programs
 */
export const answeredUntil = (answers: Effect.Effect<ShapeAnswers>) =>
  Effect.fnUntraced(function* (input: {
    readonly enough: (answers: ShapeAnswers) => boolean
    readonly message: string
  }): Effect.fn.Return<void, JourneyFailed> {
    const reached = yield* answers.pipe(
      Effect.map(input.enough),
      Effect.repeat({ schedule: Schedule.spaced("500 millis"), until: (enough) => enough }),
      Effect.timeoutOption(feedLimit)
    )
    yield* ensure(input.message)(O.isSome(reached))
  })

/**
 * Require that the private page only read the feed, renewed its permission and loaded its own files.
 *
 * @category programs
 */
export const onlyFeedTraffic = Effect.fn("journey.feed.traffic")(function* (
  profile: Profile
): Effect.fn.Return<Effect.Success<Profile["counts"]>, JourneyFailed> {
  const traffic = yield* profile.counts
  yield* ensure("The private page sent something other than reads of the inventory feed.")(
    traffic.unexpected === 0 && traffic.sockets === 0 && traffic.feed > 0
  )
  return traffic
})
