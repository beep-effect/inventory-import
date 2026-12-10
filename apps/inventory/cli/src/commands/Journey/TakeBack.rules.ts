/**
 * What `journey take-back` reads once the sample is imported, and how it judges it: the Items page before and after,
 * the take-back's confirm, the Result step after it and the Activity line. Every item the import created must be gone,
 * and the take-back recorded with the number it removed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Seen } from "./ImportSample.rules.ts"
import { countLabels, firstNumber, sampleFile, spaced } from "./ImportSample.rules.ts"

/**
 * The words the journey presses and waits for after the import.
 *
 * @category constants
 */
export const takeBackWords = {
  button: "Take back this import",
  dialog: "Take back this import?",
  tookBack: `Took back ${sampleFile.name}`,
  activity: "Took back an import",
  noItems: "No items yet"
} as const

/**
 * Everything the journey read after the import, in the order it read it.
 *
 * @category models
 */
export interface TookBackSeen {
  /** What `import-sample`'s steps read, up to the Result step. */
  readonly imported: Seen
  /** The Items page's line under its title before the take-back. */
  readonly itemsBefore: string
  /** The confirm's words, "Take back 155 items". */
  readonly confirmWords: string
  /** The Result step's heading after the take-back. */
  readonly heading: string
  /** The Result step's grey line under its heading after the take-back. */
  readonly headerLine: string
  /** The Items page's line under its title after the take-back. */
  readonly itemsAfter: string
  /** The Activity page's newest "Took back an import" row, if it shows one. */
  readonly activity: O.Option<string>
  /** What a page threw after the import, while the journey ran. */
  readonly problems: ReadonlyArray<string>
}

/** A whole number written with or without thousands commas. */
const wholeNumber = (digits: string): number => Number.parseInt(Str.replace(/,/g, "")(digits), 10)

/**
 * The items the Items page lists, from the line under its title: "155 items" is 155, "No items yet" is 0.
 *
 * @category rules
 */
export const itemsListed = (line: string): O.Option<number> =>
  Str.startsWith(takeBackWords.noItems)(spaced(line)) ? O.some(0) : firstNumber(line)

/**
 * The number a line says was removed: "Dana Whitfield · Dec 10 · removed 155 items" and "items_messy.csv: removed 155"
 * are 155.
 *
 * @category rules
 */
export const removedIn = (line: string): O.Option<number> =>
  Str.match(/removed (\d[\d,]*)/)(spaced(line)).pipe(O.flatMap(A.get(1)), O.map(wholeNumber))

/** What the import's Result step counted Imported, which is what a take-back must remove on a fresh stack. */
const importedCount = (seen: TookBackSeen): O.Option<number> =>
  A.findFirst(seen.imported.result, (count) => count.label === countLabels.imported).pipe(O.map((count) => count.n))

/** One number read against the count it must equal, as the sentence naming both when they differ. */
const agrees = (input: {
  readonly read: O.Option<number>
  readonly expected: number
  readonly unread: string
  readonly differs: (read: number) => string
}): ReadonlyArray<string> =>
  O.match(input.read, {
    onNone: () => [input.unread],
    onSome: (read) => (read === input.expected ? [] : [input.differs(read)])
  })

/**
 * Every way what was read says the take-back left something behind or was not recorded, each a sentence naming the
 * page, the number read and the number expected. None means every item the import created is gone and the take-back
 * is recorded with that number.
 *
 * @category rules
 */
export const takeBackDifferences = (seen: TookBackSeen): ReadonlyArray<string> =>
  O.match(importedCount(seen), {
    onNone: () => [...seen.problems, `Result: it showed no "${countLabels.imported}" count before the take-back`],
    onSome: (imported) => [
      ...seen.problems,
      ...agrees({
        read: itemsListed(seen.itemsBefore),
        expected: imported,
        unread: `Items: its line "${seen.itemsBefore}" gives no number of items before the take-back`,
        differs: (n) => `Items: it listed ${n} before the take-back, but the import created ${imported}`
      }),
      ...agrees({
        read: firstNumber(seen.confirmWords),
        expected: imported,
        unread: `Take back: its confirm said "${seen.confirmWords}", with no number of items`,
        differs: () => `Take back: its confirm said "${seen.confirmWords}", but the import created ${imported}`
      }),
      ...(seen.heading === takeBackWords.tookBack
        ? []
        : [`Result: its heading reads "${seen.heading}" after the take-back, not "${takeBackWords.tookBack}"`]),
      ...agrees({
        read: removedIn(seen.headerLine),
        expected: imported,
        unread: `Result: its line "${seen.headerLine}" says nothing removed`,
        differs: (n) => `Result: it says removed ${n}, but the import created ${imported}`
      }),
      ...agrees({
        read: itemsListed(seen.itemsAfter),
        expected: 0,
        unread: `Items: its line "${seen.itemsAfter}" gives no number of items after the take-back`,
        differs: (n) => `Items: it still lists ${n} after the take-back; every item the import created should be gone`
      }),
      ...O.match(seen.activity, {
        onNone: () => [`Activity: it shows no "${takeBackWords.activity}" line`],
        onSome: (line) =>
          agrees({
            read: removedIn(line),
            expected: imported,
            unread: `Activity: its line "${line}" says nothing removed`,
            differs: (n) => `Activity: it says removed ${n}, but the import created ${imported}`
          })
      })
    ]
  })

/**
 * What was read after the import, one line a step, as the record keeps it and the journey prints it.
 *
 * @category rules
 */
export const tookBackLines = (seen: TookBackSeen): ReadonlyArray<string> => [
  `Items, before: ${seen.itemsBefore}`,
  `Take back: ${seen.confirmWords}`,
  `Result: ${seen.heading} · ${seen.headerLine}`,
  `Items, after: ${seen.itemsAfter}`,
  `Activity: ${O.getOrElse(seen.activity, () => "no take-back line")}`
]

/**
 * The record written beside the screenshots: what was read, every difference, and the verdict, as JSON.
 *
 * @category rules
 */
export const tookBackJson = (input: {
  readonly origin: string
  readonly seen: TookBackSeen
  readonly differences: ReadonlyArray<string>
}): string =>
  Formatter.formatJson(
    {
      origin: input.origin,
      seen: {
        ...input.seen,
        imported: {
          ...input.seen.imported,
          rowsRead: O.getOrNull(input.seen.imported.rowsRead),
          confirmed: O.getOrNull(input.seen.imported.confirmed)
        },
        activity: O.getOrNull(input.seen.activity)
      },
      differences: input.differences,
      verdict: A.isReadonlyArrayNonEmpty(input.differences) ? "FAIL" : "PASS"
    },
    { space: 2 }
  )

/**
 * The last line when the take-back left nothing behind.
 *
 * @category rules
 */
export const tookBackPassed = (seen: TookBackSeen): string =>
  `take-back PASS  took back ${O.getOrElse(importedCount(seen), () => 0)} items: the Items page lists none of them, and the Result step and Activity record the take-back`

/**
 * The sentence when it did not.
 *
 * @category rules
 */
export const tookBackDiffer = (wrong: number): string =>
  `${wrong} ${wrong === 1 ? "thing disagrees" : "things disagree"} between the import, the take-back and what is stored`
