/**
 * The form of the vendors popover: up to three lines of boxes (a name, the vendor's SKU, a unit cost, a lead time,
 * and which one is preferred), the first array of boxes on `@inventory/form`. Save writes the cell's JSON, in the
 * brief's own keys, as the popover always has.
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

import { Read, readVendors } from "@inventory/catalog-domain/Review/CellReading.rules"
import type { Across } from "@inventory/form/Form.rules"
import { across } from "@inventory/form/Form.rules"

import { catalogForms } from "./Catalog/CatalogForms.runtime.ts"
import { VendorDraft, emptyVendor, vendorsCell } from "./internal/cellDrafts.ts"

/** The most vendor lines the popover offers: an item has at most three vendors (`ItemFields`). */
export const maxVendors = 3

/**
 * The popover's lines, one empty line when the cell names no vendor. Each box is read as its text: every rule of a
 * line is said across it (`vendorsAcross`).
 */
export class VendorsForm extends S.Opaque<VendorsForm, { readonly brand: unique symbol }>()(
  S.Struct({
    vendors: S.Array(VendorDraft).pipe(
      S.annotateKey({ description: "The vendor lines as typed, at most three" }),
      S.withConstructorDefault(Effect.succeed([emptyVendor]))
    )
  }).annotate({ description: "The vendors popover's lines of boxes" })
) {}

/** What the vendors popover holds as typed: its lines of boxes. */
export declare namespace VendorsForm {
  export interface Encoded {
    readonly vendors: ReadonlyArray<VendorDraft.Encoded>
  }
}

/** What the vendors popover holds as typed. */
export type VendorsValues = VendorsForm.Encoded

/** The reader's sentence for the cell these lines write, or none when it reads. */
const sentenceOf = (lines: ReadonlyArray<VendorDraft.Encoded>): O.Option<string> =>
  Read.$match({ Ok: () => O.none<string>(), Bad: ({ message }) => O.some(message) })(readVendors(vendorsCell(lines)))

/** A line that reads: what stands before a line and beside a box, so the reader's sentence is about that box. */
const readingLine: VendorDraft.Encoded = VendorDraft.make({ name: "Reading", cost: "1" })

/** One line of the popover and its place among the lines, from 0. */
interface Placed {
  readonly at: number
  readonly line: VendorDraft.Encoded
}

/** The reader's sentence for one line, set in its place after lines that read. */
const placedSentence = ({ at, line }: Placed): O.Option<string> =>
  sentenceOf(A.append(A.take(A.replicate(readingLine, maxVendors), at), line))

/** What the reader says of a line's name: "Vendor 2 has no name.", or nothing. */
const nameSentence = ({ at, line }: Placed): O.Option<string> =>
  placedSentence({ at, line: { ...readingLine, name: line.name } })

/**
 * What the reader says of a line's cost or lead time, read with the line's own name. A line with no name is said
 * once, on its name: a sentence the box would share with the name is the name's.
 */
const boxSentence =
  // literal-case: the field names in the vendor form
  (key: "cost" | "lead") =>
    ({ at, line }: Placed): O.Option<string> =>
      O.filter(
        placedSentence({ at, line: { ...readingLine, name: line.name, [key]: line[key] } }),
        (sentence) => !O.contains(nameSentence({ at, line }), sentence)
      )

/** A rule of the line at `at`, said on its box (`vendors[1].cost`) while that line is in the popover. */
const lineRule = (rule: {
  readonly at: number
  // literal-case: the field names in the vendor form
  readonly box: "name" | "cost" | "lead"
  readonly said: (placed: Placed) => O.Option<string>
}): Across<VendorsValues> =>
  across<VendorsValues>()(`vendors[${rule.at}].${rule.box}`, (values) =>
    O.flatMap(A.get(values.vendors, rule.at), (line) => rule.said({ at: rule.at, line }))
  )

/**
 * The rules across the popover's boxes: for each line its name, its cost and its lead time, and for the lines
 * together how many there are (read on lines that read, so only their count can be wrong).
 */
export const vendorsAcross: ReadonlyArray<Across<VendorsValues>> = [
  ...A.flatMap(
    A.makeBy(maxVendors, (at) => at),
    (at) => [
      lineRule({ at, box: "name", said: nameSentence }),
      lineRule({ at, box: "cost", said: boxSentence("cost") }),
      lineRule({ at, box: "lead", said: boxSentence("lead") })
    ]
  ),
  across<VendorsValues>()("vendors", (values) => sentenceOf(A.map(values.vendors, () => readingLine)))
]

/** The vendors popover's form: its submit gives the cell's JSON, which the popover's `save` writes. */
export const vendorsForm = catalogForms.make({
  schema: VendorsForm,
  across: vendorsAcross,
  submit: dual(2, (read: VendorsForm, _context: { readonly values: VendorsValues }) =>
    Effect.succeed(vendorsCell(read.vendors))
  )
})
