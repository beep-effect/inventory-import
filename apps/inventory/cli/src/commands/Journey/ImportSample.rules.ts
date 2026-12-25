/**
 * What `journey import-sample` reads on the import's screens and how it judges it: the counts the Review shows, the
 * number the confirm says it will import, and the counts the Result step shows, which must agree with each other and
 * add up to the rows read from the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * The sample file the journey imports, and the words it clicks and waits for.
 *
 * @category constants
 */
export const sampleFile = {
  name: "items_messy.csv",
  use: "Use items_messy.csv",
  firstScreen: "Sample files",
  result: "Imported items_messy.csv"
} as const

/**
 * The words of the counts read on both steps.
 *
 * @category constants
 */
export const countLabels = {
  ready: "Ready",
  already: "Already there",
  all: "All",
  imported: "Imported",
  updated: "Updated",
  notImported: "Not imported"
} as const

/**
 * One count as a screen shows it: its words and its number.
 *
 * @category models
 */
export interface Count {
  readonly label: string
  readonly n: number
}

/**
 * Everything the journey read, in the order it read it.
 *
 * @category models
 */
export interface Seen {
  /** A repeatable upload must increase inventory by the number of new items. */
  readonly inventory?: {
    readonly fileName: string
    readonly baseline: number
    readonly expected: number
    readonly after: string
  }
  /** The Review's line that starts "N rows read". */
  readonly readLine: string
  /** The rows read from the file, from that line. */
  readonly rowsRead: O.Option<number>
  /** The Review's Show radios: each outcome with its count, and All. */
  readonly review: ReadonlyArray<Count>
  /** The confirm button's words, "Import N items". */
  readonly confirmWords: string
  /** The number the confirm said it would import. */
  readonly confirmed: O.Option<number>
  /** The Result step's grey line under its title. */
  readonly resultLine: string
  /** The Result step's "Rows to show" buttons. */
  readonly result: ReadonlyArray<Count>
  /** What a page threw while the journey ran. */
  readonly problems: ReadonlyArray<string>
}

/** Text with each run of white space read as one space, trimmed. */
export const spaced = (text: string): string => Str.trim(Str.replace(/\s+/g, " ")(text))

/** A whole number written with or without thousands commas. */
const wholeNumber = (digits: string): number => Number.parseInt(Str.replace(/,/g, "")(digits), 10)

/**
 * A count from its words: "Needs a decision 24" is the label "Needs a decision" and the number 24. Words that end in no
 * number are not a count.
 *
 * @category rules
 */
export const countOf = (text: string): O.Option<Count> =>
  Str.match(/^(.*?)\s+(\d[\d,]*)$/)(spaced(text)).pipe(
    O.flatMap((found) =>
      O.all({ label: A.get(found, 1), digits: A.get(found, 2) }).pipe(
        O.map(({ label, digits }) => ({ label, n: wholeNumber(digits) }))
      )
    )
  )

/**
 * Every count among the texts, in their order; a text that is not a count is skipped.
 *
 * @category rules
 */
export const countsOf = (texts: ReadonlyArray<string>): ReadonlyArray<Count> => A.getSomes(A.map(texts, countOf))

/**
 * The first number of a line, the rows read in "200 rows read · 20 values fixed".
 *
 * @category rules
 */
export const firstNumber = (text: string): O.Option<number> =>
  Str.match(/(\d[\d,]*)/)(spaced(text)).pipe(O.flatMap(A.get(1)), O.map(wholeNumber))

/** The count with these words, if the screen showed it. */
const named =
  (label: string) =>
  (counts: ReadonlyArray<Count>): O.Option<number> =>
    A.findFirst(counts, (count) => count.label === label).pipe(O.map((count) => count.n))

/** The count with these words, or 0 when the screen does not show it: a step shows some counts only when they hold rows. */
const namedOrNone =
  (label: string) =>
  (counts: ReadonlyArray<Count>): number =>
    O.getOrElse(named(label)(counts), () => 0)

/**
 * Refuse a generated sample that overlaps existing inventory before confirmation.
 *
 * @category predicates
 */
export const readyForSample = (input: { readonly review: ReadonlyArray<Count>; readonly expected: number }): boolean =>
  namedOrNone(countLabels.ready)(input.review) === input.expected &&
  namedOrNone(countLabels.already)(input.review) === 0

/** The sum of every count but All. */
const partsOf = (counts: ReadonlyArray<Count>): number =>
  A.reduce(
    A.filter(counts, (count) => count.label !== countLabels.all),
    0,
    (sum, count) => sum + count.n
  )

/** What a step's counts say against the rows read: the parts add up to All, and All is every row of the file. */
const addsUp = (input: {
  readonly step: string
  readonly counts: ReadonlyArray<Count>
  readonly rowsRead: O.Option<number>
}): ReadonlyArray<string> =>
  O.match(named(countLabels.all)(input.counts), {
    onNone: () => [`${input.step}: it shows no "${countLabels.all}" count`],
    onSome: (all) => {
      const parts = partsOf(input.counts)
      return [
        ...(parts === all ? [] : [`${input.step}: its counts add up to ${parts}, but All says ${all}`]),
        ...O.match(input.rowsRead, {
          onNone: () => [],
          onSome: (rows) => (rows === all ? [] : [`${input.step}: All says ${all}, but the file has ${rows} rows read`])
        })
      ]
    }
  })

/** What the Result step says against the confirm: Imported and Updated are the items the confirm said it would import. */
const resultAgrees = (seen: Seen): ReadonlyArray<string> =>
  O.match(named(countLabels.imported)(seen.result), {
    onNone: () => [`Result: it shows no "${countLabels.imported}" count`],
    onSome: (imported) =>
      O.match(seen.confirmed, {
        onNone: () => [`Confirm: its button said "${seen.confirmWords}", with no number of items`],
        onSome: (confirmed) => {
          const updated = namedOrNone(countLabels.updated)(seen.result)
          return imported + updated === confirmed
            ? []
            : [
                `Result: it says Imported ${imported}${updated === 0 ? "" : ` and Updated ${updated}`}, but the confirm said "${seen.confirmWords}"`
              ]
        }
      })
  })

/** What the confirm says against the Review: it imports the rows the Review counted Ready. */
const confirmAgrees = (seen: Seen): ReadonlyArray<string> =>
  O.match(O.all({ ready: named(countLabels.ready)(seen.review), confirmed: seen.confirmed }), {
    onNone: () => [],
    onSome: ({ ready, confirmed }) =>
      ready === confirmed ? [] : [`Confirm: it said "${seen.confirmWords}", but the Review counted Ready ${ready}`]
  })

/** Check persisted inventory independently of the Result screen's totals. */
const inventoryDifferences = (seen: Seen): ReadonlyArray<string> => {
  const inventory = seen.inventory
  if (inventory === undefined) return []
  const total = inventory.baseline + inventory.expected
  return [
    ...(namedOrNone(countLabels.imported)(seen.result) === inventory.expected
      ? []
      : [`Result: expected ${inventory.expected} new items from ${inventory.fileName}`]),
    ...(O.contains(firstNumber(inventory.after), total)
      ? []
      : [`Items: expected ${total} after importing ${inventory.fileName}, read "${inventory.after}"`])
  ]
}

/**
 * Every way what was read disagrees with itself, each a sentence naming the step, the count and both numbers. None
 * means the import's counts agree from the Review to the Result step.
 *
 * @category rules
 */
export const differences = (seen: Seen): ReadonlyArray<string> => [
  ...seen.problems,
  ...inventoryDifferences(seen),
  ...(O.isNone(seen.rowsRead) ? [`Review: its line "${seen.readLine}" gives no number of rows read`] : []),
  ...addsUp({ step: "Review", counts: seen.review, rowsRead: seen.rowsRead }),
  ...confirmAgrees(seen),
  ...resultAgrees(seen),
  ...addsUp({ step: "Result", counts: seen.result, rowsRead: seen.rowsRead })
]

/**
 * Stop before confirmation when a generated upload overlaps inventory or the built-in sample has no ready rows.
 *
 * @category rules
 */
export const reviewRefusal = ({
  review,
  expected
}: {
  readonly review: ReadonlyArray<Count>
  readonly expected: number | undefined
}): O.Option<string> => {
  if (expected !== undefined)
    return readyForSample({ review, expected })
      ? O.none()
      : O.some(`Expected ${expected} ready rows with fresh SKUs. No items were confirmed. Retry with another sample.`)
  return namedOrNone(countLabels.ready)(review) > 0
    ? O.none()
    : O.some(
        `the Review counts no row Ready (Already there ${namedOrNone(countLabels.already)(review)}): this app has imported ${sampleFile.name} before. Run the journey again with --repeatable, or run journey import-series for a fresh database`
      )
}

/** A step's counts on one line, "Needs a decision 24 · Cannot import 21 · Ready 155 · All 200". */
const countsLine = (counts: ReadonlyArray<Count>): string =>
  A.join(
    A.map(counts, (count) => `${count.label} ${count.n}`),
    " · "
  )

/**
 * What was read, as the record keeps it and the journey prints it: one line a step, in the order of the import.
 *
 * @category rules
 */
export const seenLines = (seen: Seen): ReadonlyArray<string> => [
  `Review: ${seen.readLine}`,
  `Review, Show: ${countsLine(seen.review)}`,
  `Confirm: ${seen.confirmWords}`,
  `Result: ${seen.resultLine}`,
  `Result, Rows to show: ${countsLine(seen.result)}`,
  ...(seen.inventory === undefined
    ? []
    : [
        `File: ${seen.inventory.fileName}`,
        `Items, before: ${seen.inventory.baseline}`,
        `Items, after: ${seen.inventory.after}`
      ])
]

/**
 * What the import's steps read, as the record keeps it: each number not read written as null.
 *
 * @category rules
 */
export const seenRecord = (
  seen: Seen
): Omit<Seen, "rowsRead" | "confirmed"> & { readonly rowsRead: number | null; readonly confirmed: number | null } => ({
  ...seen,
  rowsRead: O.getOrNull(seen.rowsRead),
  confirmed: O.getOrNull(seen.confirmed)
})

/**
 * The record written beside the screenshots: what was read, every difference, and the verdict, as JSON.
 *
 * @category rules
 */
export const recordJson = (input: { readonly origin: string; readonly seen: Seen }): string =>
  verdictJson({ origin: input.origin, seen: seenRecord(input.seen), differences: differences(input.seen) })

/**
 * A journey's record as JSON: where it ran, what it read (its absent values already `null`), every difference, and
 * the verdict, FAIL when there is any difference.
 *
 * @category rules
 */
export const verdictJson = (input: {
  readonly origin: string
  readonly seen: unknown
  readonly differences: ReadonlyArray<string>
}): string =>
  Formatter.formatJson(
    { ...input, verdict: A.isReadonlyArrayNonEmpty(input.differences) ? "FAIL" : "PASS" },
    { space: 2 }
  )

/**
 * The last line when every count agrees.
 *
 * @category rules
 */
export const passedLine = (seen: Seen): string =>
  `import-sample PASS  confirmed ${O.getOrElse(seen.confirmed, () => 0)}, the Result step agrees, and its counts add up to the ${O.getOrElse(seen.rowsRead, () => 0)} rows read`

/**
 * The sentence when they do not.
 *
 * @category rules
 */
export const differWords = (wrong: number): string =>
  `${wrong} ${wrong === 1 ? "count disagrees" : "counts disagree"} between the Review, the confirm and the Result step`
