/**
 * The form of the dimensions popover: length, width and height, each a box read as the import reads a dimensions
 * cell, and their unit, a choice of cm or in. Save writes the cell's JSON, in the brief's own keys, as the popover
 * always has. The one thing not to break: a box is read by `readDimensions` itself, on the cell the popover would
 * write, so its sentence is the reader's word for word; no rule of a box is written here.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { WordsShape } from "@beep/locale/Words"

import { englishWords, rowReasons } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { Read, readDimensions } from "@inventory/catalog-domain/Review/CellReading.rules"
import { fieldCodec } from "@inventory/form/Form.rules"
import { stringify } from "@inventory/ui/Json.rules"

import { catalogFormsFor } from "../Catalog/CatalogForms.runtime.ts"
import { $I } from "../internal/identity.ts"
import { dimensionsCell } from "./CellDrafts.rules.ts"
import type { DimensionsDraft } from "./values/DimensionsDraft.value.ts"

/**
 * Dimensions as the cell's JSON text: what Save writes once every box reads.
 *
 * @category formatting
 */
export const dimensionsText = (sizes: Dimensions): string =>
  stringify({ length: sizes.length, width: sizes.width, height: sizes.height, unit: sizes.unit })

/** Boxes that read: the others a box is read beside, so the reader's sentence is about that box alone. */
const readingBoxes: DimensionsDraft.Encoded = { length: "1", width: "1", height: "1", unit: "cm" }

/** The reader's sentence for the cell these boxes write, or none when it reads. */
const sentenceOf =
  (words: WordsShape) =>
  (boxes: DimensionsDraft.Encoded): O.Option<string> =>
    Read.$match({ Ok: () => O.none<string>(), Bad: ({ reason }) => O.some(words.say(reason, rowReasons)) })(
      readDimensions(dimensionsCell(boxes))
    )

/** One measurement's box: read by `readDimensions` on the cell it writes, beside two boxes that read. */
const measureBox = (words: WordsShape) => (key: "length" | "width" | "height") =>
  fieldCodec(S.Finite)({
    read: (text) =>
      O.match(sentenceOf(words)({ ...readingBoxes, [key]: text }), {
        onSome: (sentence) => Result.fail(sentence),
        // The cell read, so the box held a number: the one the cell holds, as `numberOrText` wrote it (`Number` reads
        // past the spaces around it, as that trim does).
        onNone: () => Result.succeed(Number(text))
      }),
    show: (size) => `${size}`
  })

/** The four boxes, each read into what the item stores. */
const dimensionsBoxesFor = (words: WordsShape) =>
  S.Struct({
    length: measureBox(words)("length").annotateKey({ description: "The length as typed" }),
    width: measureBox(words)("width").annotateKey({ description: "The width as typed" }),
    height: measureBox(words)("height").annotateKey({ description: "The height as typed" }),
    unit: Dimensions.fields.unit.pipe(
      S.annotateKey({ description: "The unit chosen, cm or in" }),
      S.withConstructorDefault(Effect.succeed("cm" as const))
    )
  })

/**
 * The dimensions popover's boxes, each read as the import reads the cell
 *
 * @see {@link DimensionsBoxes.Encoded} for fields such as `length` and `width`
 * @category models
 */
export class DimensionsBoxes extends S.Opaque<DimensionsBoxes, { readonly brand: unique symbol }>()(
  dimensionsBoxesFor(englishWords).pipe(
    $I.annotate("DimensionsBoxes", {
      description: "The dimensions popover's boxes, each read as the import reads the cell"
    })
  )
) {}

export declare namespace DimensionsBoxes {
  /**
   * What the dimensions popover holds as typed: the text of each measurement and the unit chosen.
   *
   * @see {@link DimensionsBoxes} for the schema that checks input fields such as `length` and `width`
   * @category models
   */
  export interface Encoded {
    readonly length: string
    readonly width: string
    readonly height: string
    // literal-case: unit symbols stored with the dimension
    readonly unit: "cm" | "in"
  }
}

/**
 * The popover's boxes read into an item's checked dimensions
 *
 * **Details**
 *
 * The contract checks the dimensions after the form decodes its boxes.
 *
 * The item's dimensions the popover's boxes read into.
 *
 * @see {@link DimensionsForm.Encoded} for the `DimensionsBoxes.Encoded` input for DimensionsForm
 * @category models
 */
export const DimensionsForm = DimensionsBoxes.pipe(
  S.decodeTo(Dimensions),
  $I.annotate("DimensionsForm", { description: "The popover's boxes read into an item's checked dimensions" })
)

export type DimensionsForm = typeof DimensionsForm.Type

export declare namespace DimensionsForm {
  /**
   * What the dimensions popover holds as typed: the text of each measurement and the unit chosen.
   *
   * @see {@link DimensionsForm} for the schema that checks the `DimensionsBoxes.Encoded` input for DimensionsForm
   * @category models
   */
  export type Encoded = DimensionsBoxes.Encoded
}

/**
 * The dimensions popover's form: its submit gives the cell's JSON, which the popover's `save` writes.
 *
 * @category constructors
 */
export const dimensionsFormFor = (words: WordsShape) =>
  catalogFormsFor(words).make({
    schema: dimensionsBoxesFor(words).pipe(S.decodeTo(Dimensions)),
    submit: dual(2, (sizes: DimensionsForm, _context: { readonly values: DimensionsForm.Encoded }) =>
      Effect.succeed(dimensionsText(sizes))
    )
  })

/**
 * The English form for editing a dimensions cell.
 *
 * @category constants
 */
export const dimensionsForm = dimensionsFormFor(englishWords)
