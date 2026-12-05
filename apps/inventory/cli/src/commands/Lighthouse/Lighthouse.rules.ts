/**
 * What `lighthouse` runs and prints: Lighthouse's words for each preset, and from each JSON report every category's
 * score and every audit that scored below 90 with the element it names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"

/**
 * Where the reports and the preview's log go, from the app's folder (git-ignored).
 *
 * @category constants
 */
export const reportFolder = ".scratch/lighthouse"

/**
 * The two presets, in the order they run.
 *
 * @category constants
 */
// literal-case: Lighthouse command-line presets.
export const presets: ReadonlyArray<"mobile" | "desktop"> = ["mobile", "desktop"]

/**
 * Lighthouse's words for one preset of the page at `url`, its reports written beside each other.
 *
 * @category rules
 */
export const lighthouseArgs = (input: {
  readonly url: string
  // literal-case: Lighthouse command-line presets.
  readonly preset: "mobile" | "desktop"
}): ReadonlyArray<string> => [
  "lighthouse@13.6.0",
  input.url,
  "--quiet",
  "--chrome-flags=--headless=new --no-sandbox",
  ...(input.preset === "desktop" ? ["--preset=desktop"] : []),
  "--output=json",
  "--output=html",
  `--output-path=${reportFolder}/${input.preset}`
]

/** The parts of a Lighthouse JSON report the summary reads; the rest of the file is ignored. */
const Report = S.fromJsonString(
  S.Struct({
    categories: S.Record(
      S.String,
      S.Struct({
        title: S.String.pipe(S.annotateKey({ description: "The category's name: Performance, Accessibility, ..." })),
        score: S.OptionFromNullOr(S.Finite).pipe(
          S.annotateKey({ description: "From 0 to 1, or null when it was not scored" })
        ),
        auditRefs: S.Array(
          S.Struct({
            id: S.String.pipe(S.annotateKey({ description: "The audit's key in `audits`" })),
            weight: S.Finite.pipe(S.annotateKey({ description: "Its weight in the category's score" }))
          })
        ).pipe(S.annotateKey({ description: "The audits the category is made of, in order" }))
      })
    ).pipe(S.annotateKey({ description: "Each category, in the report's order" })),
    audits: S.Record(
      S.String,
      S.Struct({
        title: S.String.pipe(S.annotateKey({ description: "What the audit checks" })),
        score: S.OptionFromNullOr(S.Finite).pipe(
          S.annotateKey({ description: "From 0 to 1, or null when it is not scored" })
        ),
        displayValue: S.OptionFromOptionalKey(S.String).pipe(
          S.annotateKey({ description: "The measured value, as shown" })
        ),
        details: S.OptionFromOptionalKey(
          S.Struct({
            items: S.OptionFromOptionalKey(S.Unknown).pipe(
              S.annotateKey({ description: "What the audit found, one item each" })
            )
          })
        ).pipe(S.annotateKey({ description: "The audit's findings" }))
      })
    ).pipe(S.annotateKey({ description: "Every audit, by its id" }))
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

/**
 * An audit's items, when they are a list (some audits keep an object there): each item's element, when it names one.
 * Only the summary reads them, and an audit whose items are not a list names no element.
 */
class AuditItem extends S.Opaque<AuditItem, { readonly brand: unique symbol }>()(
  S.Struct({
    node: S.OptionFromOptionalKey(
      S.Struct({
        snippet: S.OptionFromOptionalKey(S.String).pipe(S.annotateKey({ description: "The element's HTML" }))
      })
    ).pipe(S.annotateKey({ description: "The element the item names" }))
  }).pipe($I.annotate("AuditItem", { description: "A Lighthouse audit item and the element it names" }))
) {
  static readonly Collection = S.Array(AuditItem).pipe(
    withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
  )
}

/** The HTML of the first element an audit's items name, or nothing when they name none. */
const elementOf = (items: O.Option<unknown>): string =>
  items.pipe(
    O.flatMap(AuditItem.Collection.decodeUnknownOption),
    O.flatMap((list) => A.findFirst(list, (item) => O.isSome(item.node))),
    O.flatMap((item) => O.flatMap(item.node, (node) => node.snippet)),
    O.getOrElse(() => "")
  )

/** Whether an audit weighs in its category and scored below 90. */
const isBelow = (input: { readonly weight: number; readonly score: O.Option<number> }): boolean =>
  input.weight !== 0 && O.exists(input.score, (score) => score < 0.9)

/** One audit below 90: its category, its title, the value it shows and the element it names. */
const auditLine = (input: {
  readonly category: string
  readonly title: string
  readonly shown: O.Option<string>
  readonly items: O.Option<unknown>
}): string =>
  `  ${input.category}: ${input.title} ${input.shown.pipe(O.getOrElse(() => ""))} ${input.items.pipe(elementOf, Str.slice(0, 120))}`

/** Show the score as a whole number from 0 to 100. An unscored category displays 0. */
const hundred = (score: O.Option<number>): number => Math.round(O.getOrElse(score, () => 0) * 100)

/**
 * The summary's lines for one preset's report: its scores, then each weighted audit below 90.
 *
 * @category rules
 */
export const summaryLines = Effect.fn("lighthouse.summaryLines")(function* (input: {
  // literal-case: Lighthouse command-line presets.
  readonly preset: string
  readonly text: string
}): Effect.fn.Return<ReadonlyArray<string>, CommandFailed> {
  const report = yield* Report.decodeEffect(input.text).pipe(
    Effect.mapError((cause) =>
      CommandFailed.make({
        file: reportFolder,
        message: `${reportFolder}/${input.preset}.report.json is not a Lighthouse report: ${cause.message}`
      })
    )
  )
  const categories = R.values(report.categories)
  const scores = A.join(
    A.map(categories, (category) => `${category.title} ${hundred(category.score)}`),
    ", "
  )
  const below = A.flatMap(categories, (category) =>
    A.flatMap(category.auditRefs, (ref): ReadonlyArray<string> =>
      O.match(R.get(report.audits, ref.id), {
        onNone: () => [],
        onSome: (audit) =>
          isBelow({ weight: ref.weight, score: audit.score })
            ? [
                auditLine({
                  category: category.title,
                  title: audit.title,
                  shown: audit.displayValue,
                  items: O.flatMap(audit.details, (details) => details.items)
                })
              ]
            : []
      })
    )
  )
  return [`${input.preset}: ${scores}`, ...below]
})

/**
 * The last line: where the HTML reports are.
 *
 * @category constants
 */
export const reportsLine = `HTML reports: ${reportFolder}/mobile.report.html, ${reportFolder}/desktop.report.html`
