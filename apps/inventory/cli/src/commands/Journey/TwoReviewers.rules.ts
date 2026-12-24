/**
 * What `journey two-reviewers` plays and how it judges what it sees: the messy sample draft, the two rows of the group,
 * Marcus's answer, what a row's text says, what each expectation wants on both screens, and the lines it prints.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../../src/internal/identity.ts"
import { JourneyFailed } from "./Journey.errors.ts"

/**
 * What both screens must show after the reload
 *
 * **Details**
 *
 * The default `chosen` expectation keeps a row another reviewer changed. The `former` expectation checks the
 * earlier behavior that removed the later change with the group fix.
 *
 * @see {@link Expectation.Encoded} for the `chosen` and `former` states after reload
 * @category schemas
 */
// literal-case: the --expect command-line values.
export const Expectation = LiteralKit(["chosen", "former"]).pipe(
  $I.annotate("Expectation", {
    description: "What both screens must show after the reload"
  })
)

/** One expectation of {@link Expectation}. */
export type Expectation = typeof Expectation.Type

/** An expectation is written as itself. */
export declare namespace Expectation {
  /**
   * The input representation of `Expectation`.
   *
   * @see {@link Expectation} for the schema that checks the `chosen` and `former` states after reload
   * @category models
   */
  export type Encoded = Expectation
}

/** A row of the group, by the names the messy sample gives it. */
export interface GroupRow {
  readonly name: string
  readonly sku: string
}

/**
 * The row Marcus changes.
 *
 * @category constants
 */
export const changed: GroupRow = { name: "Rubber Storage Bin", sku: "XEF-3241" }

/**
 * The other row of the group, which nobody changes.
 *
 * @category constants
 */
export const untouched: GroupRow = { name: "Oak Stool", sku: "FJK-4550" }

/**
 * Marcus's answer for the changed row's date: the reading that is not the first one offered.
 *
 * @category constants
 */
export const marcusDate = "2024-06-04"

/**
 * The messy sample already has two "Finished Good" rows. Give one an ambiguous first-received date so Marcus
 * can settle a separate question on that same row after Dana accepts the category fix.
 *
 * @category rules
 */
export const draftText = Effect.fn("journey.twoReviewers.draftText")(function* (
  sample: string
): Effect.fn.Return<string, JourneyFailed> {
  const prefix = `${changed.name},475,${changed.sku},false,,`
  const original = `${prefix}2025-06-20,`
  if (!Str.includes(original)(sample)) {
    return yield* JourneyFailed.make({
      message: `items_messy.csv has no matching first-received date for ${changed.sku}`
    })
  }
  return Str.replace(original, `${prefix}04/06/2024,`)(sample)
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
 * The messy sample as it is, confirmed on the run's fresh database after the two reviewers are done: the review's
 * button, the confirm's action and what the Items screen then counts: 155 items stored.
 *
 * @category constants
 */
export const sample = {
  use: "Use items_messy.csv",
  review: "Import 155, skip 45",
  confirm: "Import 155 items",
  result: "Imported items_messy.csv",
  counted: /^155 items/
} as const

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
  /** The Items screen's count once Dana confirmed the messy sample itself: "155 items", then its order. */
  readonly sampleItems: string
  /** What the pages threw. */
  readonly problems: ReadonlyArray<string>
}

/**
 * Matches the notice that names Marcus and the retained row after Dana undoes her group fix.
 *
 * **Details**
 *
 * decision: review-names-who-changed-a-row-on-the-row-and-after-a-group-undo
 *
 * @category constants
 */
export const staysSentence = /Row \d+ was changed by Marcus Oyelaran and stays/

/** Rubber Storage Bin's row in the messy sample, as the review numbers it. */
const changedRowSentence = "Row 135 was changed by Marcus Oyelaran and stays"

/** The chosen undo names that row. The former undo has no notice for any row. */
const noticeDifferences = (input: { readonly expect: Expectation; readonly told: string }): ReadonlyArray<string> =>
  Expectation.match(input.expect, {
    chosen: () =>
      Str.includes(changedRowSentence)(input.told)
        ? []
        : [`Dana's undo: expected "${changedRowSentence}", saw "${input.told}"`],
    former: () => (found(staysSentence)(input.told) ? [`Dana's undo: unexpected notice "${input.told}"`] : [])
  })

/** One thing an expectation wants: the row, what is said about it, and whether it holds. */
// literal-case: property names on the two judged rows.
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
  ...noticeDifferences({ expect: input.expect, told: input.seen.told }),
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
  `no browser at ${A.join(
    A.map(places, (place) => diagnosticPath({ text: place, file: place })),
    ", "
  )}: set CHROME_PATH. Nothing was run.`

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
