/**
 * `ReviewColumn`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { $ReviewId } from "../../internal/identity.ts"
import { ColumnMatch } from "./ColumnMatch.value.ts"
import { ColumnSize } from "./ColumnSize.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** One column of the review: what it is called, how it is sized and drawn, and how it was found in the file. */
class ColumnData extends S.Opaque<ColumnData, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ColumnKey.pipe(S.annotateKey({ description: "The column's id: the key of its cell in every row" })),
    label: S.String.pipe(S.annotateKey({ description: "One or two words." })),
    width: S.Finite.pipe(
      S.annotateKey({
        description:
          "The least width in pixels: a `fill` column never shrinks below it (160 when not given); a `fit` column is " +
          "at least this wide even when its values are shorter. The first column stays in view when the table " +
          "scrolls sideways."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    size: ColumnSize.pipe(
      S.annotateKey({ description: "`fit` (the default) or `fill`: see `ColumnSize`." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ColumnSize>("Fit")),
      S.withConstructorDefault(Effect.succeed<ColumnSize>("Fit"))
    ),
    priority: S.Finite.pipe(
      S.annotateKey({
        description:
          "Which `fit` column gives way first when the room cannot hold them all: the lowest priority moves into the " +
          "row's detail (and, with `under`, under the record's name) before any value is cut. Higher stays longer; " +
          "ties go from the right. `core` counts as 1, anything else as 0, unless a number is given."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unit: S.String.pipe(
      S.annotateKey({
        description: 'A second, quieter header line under the label: the unit the values are in ("USD", "kg", "days").'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unitFrom: ColumnKey.pipe(
      S.annotateKey({
        description:
          'The column that holds each row\'s unit, for a quantity whose unit is the row\'s own ("120 EA", "4 KG"): ' +
          "the value is shown with it. Only what is drawn changes."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    byDefault: S.String.pipe(
      S.annotateKey({
        description:
          'What an empty cell of this column becomes when the row is imported ("0" for a quantity, "true" for ' +
          "Active): an empty cell shows it, quieter, marked as the default, so nobody reads an empty cell as a " +
          "missing value."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    // literal-case: CSS text-align, as the kit's sticky table takes it
    align: S.Literal("right").pipe(
      S.annotateKey({ description: "`right` for numbers; left out, the column is set left." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    core: S.Boolean.pipe(
      S.annotateKey({ description: "Kept in the table on a tablet. The first column always is." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    hidden: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Not shown until the person turns it on in the column menu. Its problems still show in the Status column."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    facet: S.Boolean.pipe(
      S.annotateKey({ description: "Offered as a filter by its values (a category, a supplier)." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    search: S.Boolean.pipe(
      S.annotateKey({ description: "Searched along with the name (a SKU, a code)." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    context: S.Boolean.pipe(
      S.annotateKey({
        description: 'Part of the one line of context on a phone card ("SKU HB-M6-16 · On hand 100").'
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    under: S.Boolean.pipe(
      S.annotateKey({
        description: "On a tablet this column's value sits under the name instead of in its own column (a code, a SKU)."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    code: S.Boolean.pipe(
      S.annotateKey({
        description:
          "An identifier a person compares character by character: a SKU, a part number, a barcode, a lot or " +
          "serial, a document number. Set in the monospace face wherever it shows. Never for names, quantities or " +
          "money."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    match: ColumnMatch.pipe(
      S.annotateKey({ description: "How the column was found in the file, when the caller says" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annoteSchema("ReviewColumn", { description: "One column of the review" }))
) {}

/** A column's schema-backed metadata and its required drawing capability. */
export type ReviewColumn = ColumnData & { readonly display: (value: string) => string }

/** Builds column metadata once; functions are capabilities, outside the data schema. */
export const ReviewColumn = {
  make: (
    input: Parameters<typeof ColumnData.make>[0] & { readonly display: (value: string) => string }
  ): ReviewColumn => {
    const { display, ...data } = input
    return { ...ColumnData.make(data), display }
  }
}
