/**
 * What the review proposes for a cell that could be read another way: a stored suggestion, or a rule's one reading.
 * Its package's own: `Review.rules.ts` asks `proposeFor`, and `review` decides what a proposal does to a row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  Suggestion,
  suggestionField as suggestionFieldOf,
  suggestionFits
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import {
  Category,
  categories as categoryValues,
  categoryWords
} from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldWords } from "@inventory/catalog-contract/values/Field.value"

import { plural } from "../../Words.rules.ts"
import {
  DateReadings,
  categoryStem,
  dateReadings,
  decimalComma,
  isCategory,
  named,
  readDate,
  readDecimal,
  readVendors,
  said,
  thousandsComma,
  twoDigitYear,
  wasRead,
  withPreferred
} from "../CellReading.rules.ts"
import {
  cellValue,
  discontinuedYetActive,
  inCapitals,
  isBooleanField,
  isDateField,
  isSku,
  ruleFor
} from "../CellRules.rules.ts"
import { keepSome } from "../Mapping.rules.ts"
import type { DateField } from "../values/DateField.value.ts"
import type { ProblemKindId } from "../values/ProblemKindId.value.ts"
import { Proposal } from "../values/Proposal.value.ts"
import type { Context, FileRow } from "./context.ts"
import { preferredOf } from "./context.ts"

const quoted = (text: string): string => (Str.isEmpty(text) ? "An empty cell" : said(text))

/** A fixed rule's proposal: no stored suggestion behind it. */
const proposal = (parts: Omit<(typeof Proposal)["~type.make.in"], "by" | "suggestionId">): Proposal =>
  Proposal.make({
    ...parts,
    by: "Rule",
    suggestionId: O.none()
  })

/**
 * The picks of a proposal with one value to take: no other value to pick, no words for it (it speaks for itself),
 * and it writes its own field. A proposal that asks spreads it first and gives what it has.
 */
/** The kind a form-only fix is filed under, by its field. */
const ruleKind = (field: Field): ProblemKindId =>
  field === "sku" || field === "name"
    ? "spaces"
    : field === "uom"
      ? "uom"
      : field === "category"
        ? "category"
        : field === "unitCost"
          ? "cost"
          : field === "tags"
            ? "tags"
            : isBooleanField(field)
              ? "boolean"
              : "date"

/**
 * The one proposal for a field of a row, or none, read from the file's own values. Every `basis` is counted from the
 * file's rows. Confidence says what it is: high, a form-only fix with one reading (in force unless undone); medium, a
 * likely reading to accept or reject; low, a question with the other reading in `alternatives` and nothing
 * preselected, unless the column's own rows settle it, and then the whole column is one medium proposal.
 *
 * @category getters
 */
export const proposeFor: {
  (row: FileRow, field: Field): (ctx: Context) => O.Option<Proposal>
  (ctx: Context, row: FileRow, field: Field): O.Option<Proposal>
} = dual(3, (ctx: Context, row: FileRow, field: Field): O.Option<Proposal> =>
  O.orElse(proposeByRule(row, ctx, field), () => proposeStored(row, ctx, field))
)

/**
 * The stored suggestion for a field of a row as a proposal, where no rule answers: only for the exact cell it was
 * made for, and only while it still fits the row (`suggestionFits`). Never lossless, so it is in force only once
 * the person accepts it, and its group is the row's own, so one accept settles one row.
 */
const proposeStored: {
  (ctx: Context, field: Field): (row: FileRow) => O.Option<Proposal>
  (row: FileRow, ctx: Context, field: Field): O.Option<Proposal>
} = dual(3, (row: FileRow, ctx: Context, field: Field): O.Option<Proposal> =>
  O.map(
    A.findLast(
      ctx.suggestions,
      // A row's suggestion for this very cell: a column's is offered beside the review, not on a row.
      (s): s is Exclude<Suggestion, { readonly kind: "Column" }> =>
        Suggestion.isAnyOf(["Name", "Category"])(s) &&
        suggestionFieldOf(s) === field &&
        s.rowId === row.id &&
        s.from === row.file[field] &&
        suggestionFits({ kind: s.kind, to: s.to, file: row.file })
    ),
    (s): Proposal =>
      Proposal.make({
        field,
        kind: Suggestion.guards.Name(s) ? "missing" : "category",
        to: Suggestion.guards.Category(s) && S.is(Category)(s.to) ? categoryWords[s.to] : s.to,
        by: s.by.kind,
        suggestionId: O.some(s.id),
        lossless: false,
        confidence: s.confidence,
        basis: s.basis,
        group: `${field}:suggested:${row.id}`
      })
  )
)

const proposeByRule: {
  (ctx: Context, field: Field): (row: FileRow) => O.Option<Proposal>
  (row: FileRow, ctx: Context, field: Field): O.Option<Proposal>
} = dual(3, (row: FileRow, ctx: Context, field: Field): O.Option<Proposal> => {
  const text = row.file[field]
  const trimmed = cellValue(text)
  const rows = plural(ctx.countOf(field, text), "row", "rows")
  const rule = ruleFor({ field, text })
  if (O.isSome(rule)) {
    const { to } = rule.value
    const others = plural(ctx.countOf(field, to), "row says", "rows say")
    const spaced = (): string => `${quoted(text)} has spaces around it on ${rows}; the text itself is kept.`
    const writtenOtherwise = (): string =>
      `${quoted(trimmed)} on ${rows} is ${to} written another way; it has no other reading.`
    const asOthersSay = (): string => `${quoted(trimmed)} on ${rows}; ${others} ${to}.`
    const basis = Field.match(field, {
      sku: spaced,
      name: spaced,
      description: asOthersSay,
      category: asOthersSay,
      uom: asOthersSay,
      unitCost: () =>
        `${quoted(trimmed)} on ${rows} carries a "$"; costs are in US dollars already, and ${plural(ctx.pointCosts, "row writes", "rows write")} the digits alone.`,
      quantityOnHand: asOthersSay,
      reorderPoint: asOthersSay,
      isActive: asOthersSay,
      lotTracked: asOthersSay,
      tags: () => `${quoted(trimmed)} on ${rows} becomes ${said(to)}: tags are lower case, each once.`,
      firstReceivedOn: writtenOtherwise,
      discontinuedOn: writtenOtherwise,
      dimensions: asOthersSay,
      vendors: asOthersSay
    })
    return O.some(
      proposal({
        field,
        kind: ruleKind(field),
        to,
        lossless: true,
        confidence: "High",
        basis,
        group:
          isDateField(field) || Field.is.tags(field) || Field.is.unitCost(field)
            ? `${field}:form`
            : `${field}:${to}:form`
      })
    )
  }
  if (Str.isEmpty(trimmed) && !Field.is.isActive(field)) return O.none()
  const skuProposal = (): O.Option<Proposal> => {
    const upper = inCapitals(trimmed)
    if (!isSku(trimmed) && isSku(upper)) {
      const also = ctx.countOf("sku", upper)
      return O.some(
        proposal({
          field,
          kind: "sku",
          to: upper,
          lossless: false,
          confidence: "Medium",
          basis: `${said(trimmed)} is ${upper} in capitals, the form a SKU has${also > 0 ? `; ${plural(also, "other row already has", "other rows already have")} ${upper}, so the two would then share it` : ""}.`,
          group: "sku:capitals"
        })
      )
    }
    return O.none()
  }
  const categoryProposal = (): O.Option<Proposal> => {
    if (isCategory(text)) return O.none()
    const categories = A.map(categoryValues, (category) => categoryWords[category])
    const near = A.findFirst(categories, (category) => categoryStem(category) === categoryStem(text))
    if (O.isSome(near)) {
      return O.some(
        proposal({
          field,
          kind: "category",
          to: near.value,
          lossless: false,
          confidence: "Medium",
          basis: `${said(trimmed)} on ${rows} is close to ${near.value}, one of the ${categories.length} categories; ${plural(ctx.countOf(field, near.value), "row says", "rows say")} ${near.value}.`,
          group: `category:${near.value}:near`
        })
      )
    }
    return O.none()
  }
  const costProposal = (): O.Option<Proposal> => {
    if (O.isSome(readDecimal(text))) return O.none()
    const bare = cellValue(Str.replace(/^\$/, "")(trimmed))
    if (thousandsComma.test(bare)) {
      const digits = Str.replaceAll(",", "")(bare)
      const asDecimal = Str.replace(",", ".")(bare)
      const once = Str.split(",")(bare).length === 2 && !Str.includes(".")(bare)
      if (once && O.isSome(readDecimal(asDecimal))) {
        return O.some(
          proposal({
            field,
            kind: "cost",
            to: digits,
            lossless: false,
            confidence: "Low",
            basis: `${said(trimmed)} is ${digits} with a comma between thousands or ${asDecimal} with a decimal comma; the file does not say which.`,
            alternatives: [asDecimal],
            group: `unitCost:ask:${trimmed}`
          })
        )
      }
      if (O.isSome(readDecimal(digits))) {
        return O.some(
          proposal({
            field,
            kind: "cost",
            to: digits,
            lossless: false,
            confidence: "Medium",
            basis: `${said(trimmed)} reads as ${named(digits)} with a comma between thousands.`,
            group: "unitCost:thousands"
          })
        )
      }
    }
    if (decimalComma.test(bare)) {
      const asDecimal = Str.replace(",", ".")(bare)
      if (O.isSome(readDecimal(asDecimal))) {
        return O.some(
          proposal({
            field,
            kind: "cost",
            to: asDecimal,
            lossless: false,
            confidence: "Medium",
            basis: `${said(trimmed)} reads as ${asDecimal} with a decimal comma: a comma between thousands is followed by three digits. ${plural(ctx.pointCosts, "cost", "costs")} of ${ctx.filledOf(field)} in this file write a point.`,
            group: "unitCost:decimal-comma"
          })
        )
      }
    }
    return O.none()
  }
  const countProposal = (): O.Option<Proposal> => {
    if (!/^\d{1,3}(?:,\d{3})+$/.test(trimmed)) return O.none()
    const digits = Str.replaceAll(",", "")(trimmed)
    return O.some(
      proposal({
        field,
        kind: "number",
        to: digits,
        lossless: false,
        confidence: "Medium",
        basis: `${said(trimmed)} on ${rows} reads as ${named(digits)} with a comma between thousands: ${fieldWords[field]} is a whole number, so the comma is not a decimal one.`,
        group: `${field}:thousands`
      })
    )
  }
  const booleanProposal = (): O.Option<Proposal> => {
    if (Str.isEmpty(trimmed) || text === "true" || text === "false") return O.none()
    return O.some(
      proposal({
        field,
        kind: "boolean",
        to: "true",
        lossless: false,
        confidence: "Low",
        basis: `${said(trimmed)} on ${rows} is neither true nor false; ${plural(ctx.countOf(field, "true"), "row says", "rows say")} true and ${ctx.countOf(field, "false")} false. Only you know which this is.`,
        alternatives: ["false"],
        group: `${field}:ask:${trimmed}`
      })
    )
  }
  const dateProposal = (dateField: DateField): O.Option<Proposal> => {
    if (Str.isEmpty(trimmed) || O.isSome(readDate(text))) return O.none()
    const readings = dateReadings(text)
    // A year written with two digits is never proposed: which century it means is the person's to say.
    if (twoDigitYear(text)) return O.none()
    if (DateReadings.$is("both")(readings)) {
      const { dayFirst, monthFirst } = readings
      const { dayFirst: byDay, monthFirst: byMonth } = ctx.dateOrder[dateField]
      // The column's own rows settle the order only when they all point one way.
      if (byDay > 0 && byMonth === 0) {
        return O.some(
          proposal({
            field,
            kind: "date",
            to: dayFirst,
            lossless: false,
            confidence: "Medium",
            basis: `${plural(byDay, "date in this column can", "dates in this column can")} only be day first (as 13/04), and none can only be month first.`,
            group: `${field}:day-first`
          })
        )
      }
      if (byMonth > 0 && byDay === 0) {
        return O.some(
          proposal({
            field,
            kind: "date",
            to: monthFirst,
            lossless: false,
            confidence: "Medium",
            basis: `${plural(byMonth, "date in this column can", "dates in this column can")} only be month first (as 04/13), and none can only be day first.`,
            group: `${field}:month-first`
          })
        )
      }
      return O.some(
        proposal({
          field,
          kind: "date",
          to: monthFirst,
          lossless: false,
          confidence: "Low",
          basis: `${said(trimmed)} is ${monthFirst} with the month first or ${dayFirst} with the day first, and no other date in this column says which.`,
          alternatives: [dayFirst],
          labels: [`${monthFirst} (month first)`, `${dayFirst} (day first)`],
          group: `${field}:ask:${trimmed}`
        })
      )
    }
    return O.none()
  }
  // Discontinued and active at once: one question on the row, asked on Active, with two ways out and neither taken
  // for the person. The second reading is a value of another cell (an empty Discontinued on), so `targets` names it.
  const discontinuedProposal = (): O.Option<Proposal> => {
    if (!discontinuedYetActive(row.file)) return O.none()
    const date = cellValue(row.file.discontinuedOn)
    return O.some(
      proposal({
        field,
        kind: "discontinued",
        to: "false",
        lossless: false,
        confidence: "Low",
        basis: `The row is discontinued on ${date} and ${Str.isEmpty(trimmed) ? "says nothing about Active, which means true" : "active"}; a discontinued item is not active. Either it is not active, or it has no discontinued date.`,
        alternatives: [""],
        labels: ["Not active", "No discontinued date"],
        targets: ["isActive", "discontinuedOn"],
        group: `discontinued:ask:${row.id}`
      })
    )
  }
  const vendorsProposal = (): O.Option<Proposal> => {
    const read = readVendors(text)
    if (wasRead(read)) {
      const preferred = preferredOf(read.value)
      if (preferred.length > 1) {
        const picks = keepSome(read.value, (vendor, index) =>
          vendor.isPreferred
            ? O.map(withPreferred({ text, keep: index }), (to) => ({
                to,
                label: `${vendor.vendorName} preferred`
              }))
            : O.none()
        )
        const asked = O.map(A.head(picks), (head) =>
          proposal({
            field,
            kind: "vendors",
            to: head.to,
            lossless: false,
            confidence: "Low",
            basis: `${preferred.length} vendors are marked preferred (${A.join(
              A.map(preferred, (vendor) => named(vendor.vendorName)),
              ", "
            )}); an item has at most one.`,
            alternatives: A.map(A.drop(picks, 1), (pick) => pick.to),
            labels: A.map(picks, (pick) => pick.label),
            group: `vendors:preferred:${row.id}`
          })
        )
        if (O.isSome(asked)) return asked
      }
    }
    return O.none()
  }
  const noProposal = (): O.Option<Proposal> => O.none()
  return Field.match(field, {
    sku: skuProposal,
    name: noProposal,
    description: noProposal,
    category: categoryProposal,
    uom: noProposal,
    unitCost: costProposal,
    quantityOnHand: countProposal,
    reorderPoint: countProposal,
    isActive: () => O.orElse(booleanProposal(), discontinuedProposal),
    lotTracked: booleanProposal,
    tags: noProposal,
    firstReceivedOn: () => dateProposal("firstReceivedOn"),
    discontinuedOn: () => dateProposal("discontinuedOn"),
    dimensions: noProposal,
    vendors: vendorsProposal
  })
})
