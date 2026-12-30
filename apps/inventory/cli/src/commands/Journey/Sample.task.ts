/**
 * Shared sample uploads and inventory observations for import and take-back journeys.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import * as Csv from "@beep/csv/Csv"
import { CsvReadOptions, CsvWriteOptions } from "@beep/csv/CsvOptions"

import { skuPattern } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { spaced } from "./ImportSample.rules.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { itemsListed } from "./TakeBack.rules.ts"

/**
 * How long one step of the import has to show what the journey waits for.
 *
 * @category constants
 */
export const stepLimit = 60_000

/**
 * One promise of the page, failing as `StepThrew` with what it threw.
 *
 * @category constructors
 */
export const step = <A>(run: Parameters<typeof Effect.promise<A>>[0]): Effect.Effect<A, StepThrew> =>
  Effect.tryPromise({ try: run, catch: StepThrew.fromCause })

/**
 * Wait for the message that an item was saved.
 *
 * **Gotchas**
 *
 * The page holds the words twice from about 0.2 seconds after the message appears, because it also announces them to
 * a screen reader. A lookup by the words alone passes or throws by when it looks. This one reads the message a person sees.
 *
 * @category programs
 */
export const itemSaved = (page: Page) => (sku: string) =>
  step(() =>
    page
      .getByRole("region", { name: "Notifications" })
      .getByText(`Saved ${sku}`, { exact: true })
      .first()
      .waitFor({ timeout: stepLimit })
  )

/**
 * Give valid SKUs a fresh range while preserving repeated keys, invalid cells, spaces and case.
 *
 * @category programs
 */
export const isolatedSample = Effect.fn("journey.isolatedSample")(function* (input: {
  readonly text: string
  readonly run: string
}): Effect.fn.Return<string, JourneyFailed> {
  const { table } = yield* Csv.parse(input.text, CsvReadOptions.default).pipe(JourneyFailed.mapError())
  const header = A.head(table.records)
  if (O.isNone(header) || Str.trim(header.value[2] ?? "") !== "SKU")
    return yield* JourneyFailed.make({ message: "The messy sample's third column must be SKU" })
  const keys = A.map(table.records, (row) => Str.toUpperCase(Str.trim(row[2] ?? "")))
  const start = Number.parseInt(Str.slice(0, 8)(input.run), 16)
  const records = A.map(table.records, (row, index) => {
    const key = keys[index] ?? ""
    if (!skuPattern.test(key)) return row
    const serial = start + A.findFirstIndex(keys, (other) => other === key).pipe(O.getOrElse(() => index))
    const prefix = A.join(
      A.map([676, 26, 1], (place) => String.fromCharCode(65 + (Math.floor(serial / 10000 / place) % 26))),
      ""
    )
    const sku = `${prefix}-${Str.padStart(`${serial % 10000}`, 4, "0")}`
    return A.modify(row, 2, (cell) =>
      Str.replace(/[A-Za-z]{3}-[0-9]{4}/, Str.trim(cell) === key ? sku : Str.toLowerCase(sku))(cell)
    ).pipe(O.getOrElse(() => row))
  })
  return Csv.stringify({ records }, CsvWriteOptions.make({ formulaGuard: "None" }))
})

/**
 * Write a new copy for this run without replacing an earlier upload.
 *
 * @category programs
 */
export const writeSample = Effect.fn("journey.writeSample")(function* (input: {
  readonly folder: string
  readonly samplePath: string
  readonly run: string
  readonly name: string
}): Effect.fn.Return<{ readonly path: string; readonly expected: number }, JourneyFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const path = `${input.folder}/${input.name}`
  const text = yield* fs.readFileString(input.samplePath).pipe(JourneyFailed.mapError())
  const sample = yield* isolatedSample({ text, run: input.run })
  yield* fs.writeFileString(path, sample, { flag: "wx" }).pipe(JourneyFailed.mapError())
  return { path, expected: 155 }
})

/**
 * Reload the separate Items tab while the import’s items arrive or leave.
 *
 * @category programs
 */
export const itemsLine = Effect.fn("journey.sample.itemsLine")(function* (input: {
  readonly page: Page
  readonly expected?: number
}): Effect.fn.Return<string, StepThrew> {
  const { page, expected } = input
  // The first inventory observation on a disposable site includes loading the app and signing in.
  yield* step(() => page.getByRole("link", { name: "Items", exact: true }).first().click({ timeout: 120_000 }))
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
export const settledItems = Effect.fn("journey.sample.settledItems")(function* (input: {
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

/**
 * Read the initial inventory and, for recovery, require the saved count.
 *
 * @category programs
 */
export const baselineOn = (page: Page) =>
  Effect.fnUntraced(function* (expected?: number): Effect.fn.Return<number, StepThrew | JourneyFailed> {
    const initial = yield* itemsLine({ page, ...(expected === undefined ? {} : { expected }) })
    const count = itemsListed(initial)
    if (O.isNone(count)) return yield* JourneyFailed.make({ message: `Could not read initial inventory: ${initial}` })
    if (expected !== undefined && count.value !== expected)
      return yield* JourneyFailed.make({ message: `After recovery, expected ${expected} items but read ${initial}` })
    return count.value
  })
