/**
 * What `journey take-back` reads once the sample is imported, and how it judges it: the Items page before and after,
 * the take-back's confirm, the Result step after it and the Activity line. Every item the import created must be gone,
 * and the take-back recorded with the number it removed. With the take-back's request cut off between the catalog's
 * model and D1, the Result step opened again must also say the take-back was interrupted and has now finished.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Seen } from "./ImportSample.rules.ts"
import { countLabels, firstNumber, seenRecord, spaced, verdictJson } from "./ImportSample.rules.ts"

/**
 * A retry may undo just one confirmation that only created items, all still removable.
 *
 * @category predicates
 */
export const safeToRecover = (input: {
  readonly created: number
  readonly updated: number
  readonly restorable: number
  readonly changedCount: number
  readonly removable: number
  readonly confirmations: number
}): boolean =>
  input.confirmations === 1 &&
  input.created > 0 &&
  input.updated === 0 &&
  input.restorable === 0 &&
  input.changedCount === 0 &&
  input.removable === input.created

/**
 * The words the journey presses and waits for after the import.
 *
 * @category constants
 */
export const takeBackWords = {
  button: "Take back this import",
  dialog: "Take back this import?",
  activity: "Took back an import",
  activityLate: "Finished a take-back that was interrupted",
  interrupted: "was interrupted and has now finished",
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
  readonly fileName: string
  readonly baseline: number
  /** Whether the take-back's request was cut off mid-walk and the Result step opened again, rather than waited for. */
  readonly cutOff: boolean
  /** Each cut-off take-back tried, how it ended and what the Result step read after it. */
  readonly cuts: ReadonlyArray<string>
  /** The Items page's line under its title before the take-back. */
  readonly itemsBefore: string
  /** The confirm's words, "Take back 155 items". */
  readonly confirmWords: string
  /** The Result step's heading after the take-back. */
  readonly heading: string
  /** The Result step's grey line under its heading after the take-back. */
  readonly headerLine: string
  /** The Result step's notice that a take-back was interrupted and has now finished, if it shows one. */
  readonly notice: O.Option<string>
  /** The Items page's line under its title after the take-back. */
  readonly itemsAfter: string
  /** The Activity page's take-back row for this file ("Took back an import", or the finished one after a cut-off). */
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

/**
 * The Activity row a take-back writes: "Took back an import", or "Finished a take-back that was interrupted" when its
 * request was cut off and a read finished it.
 *
 * @category rules
 */
export const activityWords = (cutOff: boolean): string => (cutOff ? takeBackWords.activityLate : takeBackWords.activity)

/** What the import's Result step counted Imported, which is what this take-back must remove. */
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

/** The notice read against the case: after a cut-off it names what was removed, after a whole take-back it is absent. */
const noticeAgrees: {
  (imported: number): (seen: TookBackSeen) => ReadonlyArray<string>
  (seen: TookBackSeen, imported: number): ReadonlyArray<string>
} = dual(2, (seen: TookBackSeen, imported: number): ReadonlyArray<string> =>
  O.match(seen.notice, {
    onNone: () => (seen.cutOff ? [`Result: it shows no notice that the take-back ${takeBackWords.interrupted}`] : []),
    onSome: (notice) =>
      seen.cutOff
        ? agrees({
            read: removedIn(notice),
            expected: imported,
            unread: `Result: its notice "${notice}" says nothing removed`,
            differs: (n) => `Result: its notice says removed ${n}, but the import created ${imported}`
          })
        : [`Result: it says "${notice}", but the take-back was not interrupted`]
  })
)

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
        expected: seen.baseline + imported,
        unread: `Items: its line "${seen.itemsBefore}" gives no number of items before the take-back`,
        differs: (n) =>
          `Items: it listed ${n} before the take-back, but the import created ${imported} on top of ${seen.baseline}`
      }),
      ...agrees({
        read: firstNumber(seen.confirmWords),
        expected: imported,
        unread: `Take back: its confirm said "${seen.confirmWords}", with no number of items`,
        differs: () => `Take back: its confirm said "${seen.confirmWords}", but the import created ${imported}`
      }),
      ...(seen.heading === `Took back ${seen.fileName}`
        ? []
        : [`Result: its heading reads "${seen.heading}" after the take-back, not "Took back ${seen.fileName}"`]),
      ...agrees({
        read: removedIn(seen.headerLine),
        expected: imported,
        unread: `Result: its line "${seen.headerLine}" says nothing removed`,
        differs: (n) => `Result: it says removed ${n}, but the import created ${imported}`
      }),
      ...noticeAgrees(seen, imported),
      ...agrees({
        read: itemsListed(seen.itemsAfter),
        expected: seen.baseline,
        unread: `Items: its line "${seen.itemsAfter}" gives no number of items after the take-back`,
        differs: (n) =>
          seen.baseline > 0
            ? `Items: it lists ${n} after the take-back, expected the original ${seen.baseline}`
            : `Items: it still lists ${n} after the take-back; every item the import created should be gone`
      }),
      ...O.match(seen.activity, {
        onNone: () => [`Activity: it shows no "${activityWords(seen.cutOff)}" line`],
        onSome: (line) =>
          !Str.includes(` ${seen.fileName}: removed `)(line)
            ? [`Activity: the take-back does not name ${seen.fileName}`]
            : agrees({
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
  `Items, initial: ${seen.baseline}`,
  `Items, before: ${seen.itemsBefore}`,
  `Take back: ${seen.confirmWords}`,
  `Result: ${seen.heading} · ${seen.headerLine}`,
  ...A.map(seen.cuts, (cut) => `Cut off: ${cut}`),
  ...(seen.cutOff ? [`Result, notice: ${O.getOrElse(seen.notice, () => "none")}`] : []),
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
  verdictJson({
    origin: input.origin,
    seen: {
      ...input.seen,
      imported: seenRecord(input.seen.imported),
      notice: O.getOrNull(input.seen.notice),
      activity: O.getOrNull(input.seen.activity)
    },
    differences: input.differences
  })

/**
 * The last line when the take-back left nothing behind.
 *
 * @category rules
 */
export const tookBackPassed = (seen: TookBackSeen): string =>
  seen.cutOff
    ? `take-back PASS  a take-back of ${O.getOrElse(importedCount(seen), () => 0)} items cut off mid-walk was finished when the Result step opened again: the Items page lists none of them, and the Result step and Activity say it was interrupted and has now finished`
    : `take-back PASS  took back ${O.getOrElse(importedCount(seen), () => 0)} items: the Items page lists none of them, and the Result step and Activity record the take-back`

/**
 * The sentence when it did not.
 *
 * @category rules
 */
export const tookBackDiffer = (wrong: number): string =>
  `${wrong} ${wrong === 1 ? "thing disagrees" : "things disagree"} between the import, the take-back and what is stored`
