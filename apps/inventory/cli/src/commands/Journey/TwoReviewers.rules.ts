/**
 * What `journey two-reviewers` plays and how it judges what it sees: the five-row draft, the two rows of the group,
 * Marcus's answer, what a row's text says, what each expectation wants on both screens, and the lines it prints.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { JourneyFailed } from "./Journey.errors.ts"

/**
 * `--expect chosen` (the default): the behaviour Benjamin chose. `--expect former`: today's group undo.
 *
 * @category schemas
 */
export const Expectation = LiteralKit(["chosen", "former"]).annotate({
  description: "What both screens must show after the reload"
})

/** One expectation of {@link Expectation}. */
export type Expectation = typeof Expectation.Type

/** An expectation is written as itself. */
export declare namespace Expectation {
  export type Encoded = Expectation
}

/** A row of the group, by the names the clean sample gives it. */
export interface GroupRow {
  readonly name: string
  readonly sku: string
}

/**
 * The row Marcus changes.
 *
 * @category constants
 */
export const changed: GroupRow = { name: "Oak Foam Insert", sku: "SHH-9574" }

/**
 * The other row of the group, which nobody changes.
 *
 * @category constants
 */
export const untouched: GroupRow = { name: "Poly Label Roll", sku: "GZN-1338" }

/**
 * Marcus's answer for the changed row's date: the reading that is not the first one offered.
 *
 * @category constants
 */
export const marcusDate = "2024-06-04"

/** The columns of the clean sample the draft edits, where it has them. */
interface Columns {
  readonly category: O.Option<number>
  readonly received: O.Option<number>
}

/** Whether a cell is the category of a row of the group: rows 1 and 2 say "Finished Good", one group's fix. */
const isGroupCategory = (input: { readonly row: number; readonly at: number; readonly columns: Columns }): boolean =>
  O.isSome(A.get([changed.sku, untouched.sku], input.row)) && O.contains(input.columns.category, input.at)

/** Whether a cell is row 1's first received: "04/06/2024", a date with two readings. */
const isFirstReceived = (input: { readonly row: number; readonly at: number; readonly columns: Columns }): boolean =>
  input.row === 0 && O.contains(input.columns.received, input.at)

/** One cell of the draft: the sample's, or the edit the draft makes there. */
const draftCell = (input: {
  readonly row: number
  readonly at: number
  readonly cell: string
  readonly columns: Columns
}): string => (isGroupCategory(input) ? "Finished Good" : isFirstReceived(input) ? "04/06/2024" : input.cell)

/** One row of the draft, from the sample's row of the same place; the first two must be the group's. */
const draftRow = Effect.fn("journey.twoReviewers.draftRow")(function* (input: {
  readonly line: string
  readonly row: number
  readonly columns: Columns
}): Effect.fn.Return<string, JourneyFailed> {
  // The clean sample quotes only its JSON columns, which come after these two, so the split is exact up to them.
  const cells = Str.split(",")(input.line)
  const wanted = A.get([changed.sku, untouched.sku], input.row)
  if (O.isSome(wanted) && !O.contains(A.get(cells, 0), wanted.value)) {
    return yield* JourneyFailed.make({ message: `items_clean.csv row ${input.row + 1} is not ${wanted.value}` })
  }
  return A.join(
    A.map(cells, (cell, at) => draftCell({ row: input.row, at, cell, columns: input.columns })),
    ","
  )
})

/**
 * The five-row file, from the clean sample's first five rows (`public/samples/items_clean.csv`): a group of two, and a
 * date question on one of them. The shipped messy sample has no group whose rows ask a second question a person
 * settles by hand.
 *
 * @category rules
 */
export const draftText = Effect.fn("journey.twoReviewers.draftText")(function* (
  sample: string
): Effect.fn.Return<string, JourneyFailed> {
  const lines = Str.split("\n")(sample)
  const first = yield* Effect.fromOption(A.head(lines)).pipe(
    Effect.mapError(() => JourneyFailed.make({ message: "items_clean.csv is empty" }))
  )
  const header = Str.split(",")(first)
  const columns: Columns = {
    category: A.findFirstIndex(header, (name) => name === "category"),
    received: A.findFirstIndex(header, (name) => name === "first_received_on")
  }
  const rows = yield* Effect.forEach(A.take(A.drop(lines, 1), 5), (line, row) => draftRow({ line, row, columns }), {
    concurrency: 1
  })
  return `${A.join([first, ...rows], "\n")}\n`
})

/**
 * What a row's text says about the three things the rule is about.
 *
 * @category models
 */
export interface Judged {
  /** It shows Marcus's date. */
  readonly marcusDate: boolean
  /** The group's fix is taken: "now" or "accepted" finished-goods, and no longer "proposed". */
  readonly groupFix: boolean
  /** It names Marcus. */
  readonly namesMarcus: boolean
}

/** Whether `pattern` is found in `text`. */
const found = (pattern: RegExp) => (text: string) => O.isSome(Str.match(pattern)(text))

/**
 * What a row's text, as the All view shows it with its other fields opened, says.
 *
 * @category rules
 */
export const judge = (text: string): Judged => ({
  marcusDate: Str.includes(marcusDate)(text),
  // The category's cell reads "proposed finished-goods" while the fix is only offered; "now" or "accepted" once taken.
  groupFix: found(/(?:now|accepted) finished-goods/)(text) && !found(/proposed finished-goods/)(text),
  namesMarcus: Str.includes("Marcus")(text)
})

/** Both rows, and the counts, as one person reads them after a reload. */
export interface Reloaded {
  readonly counts: string
  readonly changed: Judged
  readonly untouched: Judged
}

/** Who each page is signed in as. */
export interface SignedIn {
  readonly a: string
  readonly b: string
}

/**
 * Everything the journey saw, in the order it prints it.
 *
 * @category models
 */
export interface Seen {
  readonly who: SignedIn
  /** The counts when the draft was fresh. */
  readonly fresh: string
  /** The counts once Dana accepted the group. */
  readonly accepted: string
  /** The changed row on Marcus's screen before Dana undid her group. */
  readonly marcusBefore: Judged
  /** What Dana's screen said once her undo landed, before the reload: the sentence naming the row that stays, or "". */
  readonly told: string
  readonly after: { readonly Dana: Reloaded; readonly Marcus: Reloaded }
  /** What the pages threw. */
  readonly problems: ReadonlyArray<string>
}

/**
 * The sentence said once a group's undo has landed, naming the row Marcus changed (Benjamin, 2026-11-30: "Row 14 was
 * changed by Dana and stays", said after the undo only).
 *
 * @category constants
 */
export const staysSentence = /Row \d+ was changed by Marcus Oyelaran and stays/

/** Whether Dana's screen, once her undo landed, said that the row Marcus changed stays. */
const toldStays = (told: string): boolean => found(staysSentence)(told)

/** What each expectation wants Dana's screen to say once her undo has landed. */
const wantedTold = Expectation.match({ chosen: () => true, former: () => false })

/** One thing an expectation wants: the row, what is said about it, and whether it holds. */
type Wanted = readonly ["changed" | "untouched", keyof Judged, boolean]

/** What each expectation says the two rows show on both screens after the reload. */
const wanted = Expectation.match({
  chosen: (): ReadonlyArray<Wanted> => [
    ["changed", "marcusDate", true],
    ["changed", "groupFix", true],
    ["changed", "namesMarcus", true],
    ["untouched", "groupFix", false]
  ],
  former: (): ReadonlyArray<Wanted> => [
    ["changed", "marcusDate", false],
    ["changed", "groupFix", false],
    ["changed", "namesMarcus", false],
    ["untouched", "groupFix", false]
  ]
})

/**
 * Every way both screens differ from the expectation, after what the pages threw.
 *
 * @category rules
 */
export const differences = (input: { readonly seen: Seen; readonly expect: Expectation }): ReadonlyArray<string> => [
  ...input.seen.problems,
  ...(toldStays(input.seen.told) === wantedTold(input.expect)
    ? []
    : [
        `Dana's screen after her undo: says the changed row stays is ${!wantedTold(input.expect)}, wanted ${wantedTold(input.expect)}`
      ]),
  ...A.flatMap(["Dana", "Marcus"] as const, (who) =>
    A.flatMap(wanted(input.expect), ([row, key, value]) => {
      const shows = input.seen.after[who][row][key]
      return shows === value ? [] : [`${who}'s screen, ${row} row: ${key} is ${shows}, wanted ${value}`]
    })
  )
]

/**
 * Everything seen, as the journey prints it: JSON, two spaces deep.
 *
 * @category rules
 */
export const seenText = (seen: Seen): string => Formatter.formatJson(seen, { space: 2 })

/**
 * The first line: the browser, its version, the server's origin and the expectation.
 *
 * @category rules
 */
export const headerLine = (input: {
  readonly executablePath: string
  readonly version: string
  readonly origin: string
  readonly expect: Expectation
}): string => `two-reviewers  ${input.executablePath} ${input.version}, ${input.origin}, --expect ${input.expect}`

/**
 * The last line when both screens show what the run expects.
 *
 * @category rules
 */
export const passedLine = (expect: Expectation): string =>
  `two-reviewers OK  both screens after the reload show the ${expect} behaviour`

/**
 * The sentence when they do not.
 *
 * @category rules
 */
export const differWords = (input: { readonly wrong: number; readonly expect: Expectation }): string =>
  `${input.wrong} differ from the ${input.expect} behaviour`

/**
 * The sentence when no browser is at any of the places looked at.
 *
 * @category rules
 */
export const noBrowser = (places: ReadonlyArray<string>): string =>
  `no browser at ${A.join(places, ", ")}: set CHROME_PATH. Nothing was run.`

/**
 * The development server ended before it served its port.
 *
 * @category rules
 */
export const stoppedWords = (input: { readonly code: number; readonly said: string }): string =>
  `the development server stopped (exit ${input.code}): ${input.said}`

/**
 * The development server never said it serves its port.
 *
 * @category rules
 */
export const lateWords = (input: { readonly port: number }): string =>
  `the development server did not serve port ${input.port} in 180 s`
