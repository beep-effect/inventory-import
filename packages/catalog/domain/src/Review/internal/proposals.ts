/**
 * What the review proposes for a cell that could be read another way: a stored suggestion, or a rule's one reading.
 * Its package's own: `Review.rules.ts` asks `proposeFor`, and `review` decides what a proposal does to a row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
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
import { Field } from "@inventory/catalog-contract/values/Field.value"

import {
  DateReadings,
  categoryStem,
  dateReadings,
  decimalComma,
  isCategory,
  readDate,
  readDecimal,
  readVendors,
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

const evidence = ProposalEvidence.cases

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
    ? "Spaces"
    : field === "uom"
      ? "Uom"
      : field === "category"
        ? "Category"
        : field === "unitCost"
          ? "Cost"
          : field === "tags"
            ? "Tags"
            : isBooleanField(field)
              ? "Boolean"
              : "Date"

/**
 * The one proposal for a field of a row, or none, read from the file's own values. Every `basis` is counted from the
 * file's rows. Confidence says what it is: high, a form-only fix with one reading (in force unless undone); medium, a
 * likely reading to accept or reject; low, a question with the other reading in `alternatives` and nothing
 * preselected, unless the column's own rows settle it, and then the whole column is one medium proposal.
 *
 * **Example** (Offer the canonical spelling of a unit)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * import * as English from "@beep/locale/English"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const table = StagedTable.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
 *   rows: [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
 * })
 * const after = review({
 *   table, formatters: English.formatters, choices: [], decisions: {},
 *   storedItems: [], createdIds: [], suggestions: [], itemsOf: itemsOfRow
 * })
 *
 * const unit = A.findFirst(after.rows[0]?.proposals ?? [], (proposal) => proposal.field === "uom")
 * O.map(unit, (proposal) => proposal.to) // => O.some("BX")
 * ```
 *
 * @category getters
 */
export const proposeFor: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Offer the canonical spelling of a unit)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as A from "effect/Array"
   * import * as English from "@beep/locale/English"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
   * import { makeContext } from "./context.ts"
   * import { proposeFor } from "./proposals.ts"
   *
   * const table = StagedTable.make({
   *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
   *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
   *   rows: [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
   * })
   * const context = makeContext({
   *   table, formatters: English.formatters, choices: [], storedItems: [], suggestions: [], itemsOf: () => []
   * })
   * const row = O.getOrThrow(A.head(context.rows))
   * const after = proposeFor(row, "uom")(context)
   *
   * O.isSome(after) && after.value.to // => "BX"
   * ```
   */
  (row: FileRow, field: Field): (ctx: Context) => O.Option<Proposal>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Offer the canonical spelling of a unit)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as A from "effect/Array"
   * import * as English from "@beep/locale/English"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
   * import { makeContext } from "./context.ts"
   * import { proposeFor } from "./proposals.ts"
   *
   * const table = StagedTable.make({
   *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
   *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
   *   rows: [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
   * })
   * const context = makeContext({
   *   table, formatters: English.formatters, choices: [], storedItems: [], suggestions: [], itemsOf: () => []
   * })
   * const row = O.getOrThrow(A.head(context.rows))
   * const after = proposeFor(context, row, "uom")
   *
   * O.isSome(after) && after.value.to // => "BX"
   * ```
   */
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
        kind: Suggestion.guards.Name(s) ? "Missing" : "Category",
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
  const rows = ctx.countOf(field, text)
  const rule = ruleFor({ field, text })
  if (O.isSome(rule)) {
    const { to } = rule.value
    const agreeing = ctx.countOf(field, to)
    const spaced = () => evidence.TrimSpaces.make({ cell: text, rows })
    const writtenOtherwise = () => evidence.EquivalentSpelling.make({ cell: trimmed, rows, to })
    const asOthersSay = () => evidence.OtherRowsSay.make({ cell: trimmed, rows, agreeing, to })
    const basis = Field.match(field, {
      sku: spaced,
      name: spaced,
      description: asOthersSay,
      category: asOthersSay,
      uom: asOthersSay,
      unitCost: () => evidence.DollarSign.make({ cell: trimmed, rows, writing: ctx.pointCosts }),
      quantityOnHand: asOthersSay,
      reorderPoint: asOthersSay,
      isActive: asOthersSay,
      lotTracked: asOthersSay,
      tags: () => evidence.CanonicalTags.make({ cell: trimmed, rows, quotedTo: to }),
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
          kind: "Sku",
          to: upper,
          lossless: false,
          confidence: "Medium",
          basis:
            also > 0
              ? evidence.CapitalSkuShared.make({ cell: trimmed, to: upper, rivals: also })
              : evidence.CapitalSku.make({ cell: trimmed, to: upper }),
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
          kind: "Category",
          to: near.value,
          lossless: false,
          confidence: "Medium",
          basis: evidence.NearCategory.make({
            cell: trimmed,
            rows,
            to: near.value,
            count: categories.length,
            agreeing: ctx.countOf(field, near.value)
          }),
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
            kind: "Cost",
            to: digits,
            lossless: false,
            confidence: "Low",
            basis: evidence.PossibleCommaReadings.make({ cell: trimmed, digits, decimal: asDecimal }),
            alternatives: [asDecimal],
            group: `unitCost:ask:${trimmed}`
          })
        )
      }
      if (O.isSome(readDecimal(digits))) {
        return O.some(
          proposal({
            field,
            kind: "Cost",
            to: digits,
            lossless: false,
            confidence: "Medium",
            basis: evidence.ThousandsCost.make({ cell: trimmed, clippedDigits: digits }),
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
            kind: "Cost",
            to: asDecimal,
            lossless: false,
            confidence: "Medium",
            basis: evidence.DecimalCommaCost.make({
              cell: trimmed,
              decimal: asDecimal,
              costs: ctx.pointCosts,
              filled: ctx.filledOf(field)
            }),
            group: "unitCost:decimal-comma"
          })
        )
      }
    }
    return O.none()
  }
  const countProposal = (field: "quantityOnHand" | "reorderPoint"): O.Option<Proposal> => {
    if (!/^\d{1,3}(?:,\d{3})+$/.test(trimmed)) return O.none()
    const digits = Str.replaceAll(",", "")(trimmed)
    return O.some(
      proposal({
        field,
        kind: "Number",
        to: digits,
        lossless: false,
        confidence: "Medium",
        basis: evidence.ThousandsCount.make({ cell: trimmed, rows, clippedDigits: digits, field }),
        group: `${field}:thousands`
      })
    )
  }
  const booleanProposal = (): O.Option<Proposal> => {
    if (Str.isEmpty(trimmed) || text === "true" || text === "false") return O.none()
    return O.some(
      proposal({
        field,
        kind: "Boolean",
        to: "true",
        lossless: false,
        confidence: "Low",
        basis: evidence.UnknownBoolean.make({
          cell: trimmed,
          rows,
          agreeing: ctx.countOf(field, "true"),
          falseCount: ctx.countOf(field, "false")
        }),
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
    if (DateReadings.$is("Both")(readings)) {
      const dayFirst = DateTime.formatIsoDateUtc(readings.dayFirst)
      const monthFirst = DateTime.formatIsoDateUtc(readings.monthFirst)
      const { dayFirst: byDay, monthFirst: byMonth } = ctx.dateOrder[dateField]
      // The column's own rows settle the order only when they all point one way.
      if (byDay > 0 && byMonth === 0) {
        return O.some(
          proposal({
            field,
            kind: "Date",
            to: dayFirst,
            lossless: false,
            confidence: "Medium",
            basis: evidence.DayFirst.make({ dates: byDay }),
            group: `${field}:day-first`
          })
        )
      }
      if (byMonth > 0 && byDay === 0) {
        return O.some(
          proposal({
            field,
            kind: "Date",
            to: monthFirst,
            lossless: false,
            confidence: "Medium",
            basis: evidence.MonthFirst.make({ dates: byMonth }),
            group: `${field}:month-first`
          })
        )
      }
      return O.some(
        proposal({
          field,
          kind: "Date",
          to: monthFirst,
          lossless: false,
          confidence: "Low",
          basis: evidence.AmbiguousDate.make({ cell: trimmed, monthFirst, dayFirst }),
          alternatives: [dayFirst],
          labels: [
            evidence.MonthFirstLabel.make({ date: monthFirst }),
            evidence.DayFirstLabel.make({ date: dayFirst })
          ],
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
        kind: "Discontinued",
        to: "false",
        lossless: false,
        confidence: "Low",
        basis: Str.isEmpty(trimmed)
          ? evidence.DiscontinuedImplicit.make({ date })
          : evidence.DiscontinuedActive.make({ date }),
        alternatives: [""],
        labels: [evidence.NotActive.make({}), evidence.NoDiscontinuedDate.make({})],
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
                label: evidence.PreferredLabel.make({ name: vendor.vendorName })
              }))
            : O.none()
        )
        const asked = O.map(A.head(picks), (head) =>
          proposal({
            field,
            kind: "Vendors",
            to: head.to,
            lossless: false,
            confidence: "Low",
            basis: evidence.PreferredChoice.make({
              count: preferred.length,
              names: A.map(preferred, (vendor) => vendor.vendorName)
            }),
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
    quantityOnHand: () => countProposal("quantityOnHand"),
    reorderPoint: () => countProposal("reorderPoint"),
    isActive: () => O.orElse(booleanProposal(), discontinuedProposal),
    lotTracked: booleanProposal,
    tags: noProposal,
    firstReceivedOn: () => dateProposal("firstReceivedOn"),
    discontinuedOn: () => dateProposal("discontinuedOn"),
    dimensions: noProposal,
    vendors: vendorsProposal
  })
})
