/**
 * The form of the vendors popover: up to three lines of boxes (a name, the vendor's SKU, a unit cost, a lead time,
 * and which one is preferred), the first array of boxes on `@inventory/form`. Save writes the cell's JSON, in the
 * brief's own keys, as the popover always has.
 *
 * **Details**
 *
 * Every sentence about a line names its place ("Vendor 2") and, past its name, the vendor ("Vendor 2 (Acme)"), so no
 * box's codec can say it alone: each is a rule across the line, said on the box it is about. The one thing not to
 * break: each rule is `readVendors` itself, read on the cell the popover would write with that box in its place and
 * every other box reading, so a box's sentence is the reader's word for word; no rule of a box is written here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { WordsShape } from "@beep/locale/Words"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { Across } from "@inventory/form/Form.rules"
import { across } from "@inventory/form/Form.rules"

import { catalogFormsFor } from "../Catalog/CatalogForms.runtime.ts"
import { $I } from "../internal/identity.ts"
import { vendorsCell } from "./CellDrafts.rules.ts"
import { vendorSentences } from "./Vendors.rules.ts"
import { VendorDraft } from "./values/VendorDraft.value.ts"

/**
 * The most vendor lines the popover offers: an item has at most three vendors (`ItemFields`).
 *
 * @category constants
 */
export const maxVendors = 3

/**
 * The vendors popover's lines of boxes
 *
 * **Details**
 *
 * The popover's lines, one empty line when the cell names no vendor. Each box is read as its text: every rule of a
 * line is said across it (`vendorsAcrossFor`).
 *
 * @see {@link VendorsForm.Encoded} for the `vendors` field
 * @category models
 */
export class VendorsForm extends S.Opaque<VendorsForm, { readonly brand: unique symbol }>()(
  S.Struct({
    vendors: S.Array(VendorDraft).pipe(
      S.annotateKey({ description: "The vendor lines as typed, at most three" }),
      S.withConstructorDefault(Effect.succeed([VendorDraft.empty]))
    )
  }).pipe($I.annotate("VendorsForm", { description: "The vendors popover's lines of boxes" }))
) {}

export declare namespace VendorsForm {
  /**
   * What the vendors popover holds as typed: its lines of boxes.
   *
   * @see {@link VendorsForm} for the schema that checks the `vendors` field
   * @category models
   */
  export interface Encoded {
    readonly vendors: ReadonlyArray<VendorDraft.Encoded>
  }
}

/**
 * What the vendors popover holds as typed.
 *
 * @category models
 */
export type VendorsValues = VendorsForm.Encoded

/** A rule of the line at `at`, said on its box (`vendors[1].cost`) while that line is in the popover. */
const lineRule = (rule: {
  readonly at: number
  // literal-case: the field names in the vendor form
  readonly box: "name" | "cost" | "lead"
  readonly said: ReturnType<typeof vendorSentences>["nameSentence"]
}): Across<VendorsValues> =>
  across<VendorsValues>()(`vendors[${rule.at}].${rule.box}`, (values) =>
    O.flatMap(A.get(values.vendors, rule.at), (line) => rule.said({ at: rule.at, line }))
  )

/**
 * The rules across the popover's boxes: for each line its name, its cost and its lead time, and for the lines
 * together how many there are (read on lines that read, so only their count can be wrong).
 */
const vendorsAcrossFor = (words: WordsShape): ReadonlyArray<Across<VendorsValues>> => {
  const { boxSentence, countSentence, nameSentence } = vendorSentences(words)
  return [
    ...A.flatMap(
      A.makeBy(maxVendors, (at) => at),
      (at) => [
        lineRule({ at, box: "name", said: nameSentence }),
        lineRule({ at, box: "cost", said: boxSentence("cost") }),
        lineRule({ at, box: "lead", said: boxSentence("lead") })
      ]
    ),
    across<VendorsValues>()("vendors", (values) => countSentence(values.vendors))
  ]
}

/**
 * The vendors popover's form: its submit gives the cell's JSON, which the popover's `save` writes.
 *
 * @category constructors
 */
export const vendorsFormFor = (words: WordsShape) =>
  catalogFormsFor(words).make({
    schema: VendorsForm,
    across: vendorsAcrossFor(words),
    submit: dual(2, (read: VendorsForm, _context: { readonly values: VendorsValues }) =>
      Effect.succeed(vendorsCell(read.vendors))
    )
  })

/**
 * The English form for editing the vendors in a cell.
 *
 * @category constants
 */
export const vendorsForm = vendorsFormFor(englishWords)
