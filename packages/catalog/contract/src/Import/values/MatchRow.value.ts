/**
 * One row of the Match table: an item field, its matched file column, how it was matched and its example values, with
 * the table Match opens with as an annotation on the row.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { ColumnAnnotation } from "@beep/table-schema/TableAnnotations"
import { CellName, ColumnDrawing, ColumnOpening, TableOpening } from "@beep/table-schema/TableDefinition"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { MatchHow } from "./MatchHow.value.ts"

// A column drawn by a cell the Match screen registers under `name`.
const drawnBy = (name: string) => ColumnDrawing.cases.Cell.make({ name: CellName.make(name) })

/**
 * One item field and its matched file column as the Match table reads it
 *
 * **Details**
 *
 * Built in the browser from a `ColumnMatch` and the staged table's columns, never sent. The annotation is the table
 * Match opens with: the item field (with its Required badge), the file column picker, how it was matched and three
 * example values, in that order, how it was matched a quick filter and the field always shown.
 *
 * @see {@link MatchRow.Encoded} for fields such as `field` and `columnIndex`
 * @category models
 */
export class MatchRow extends S.Opaque<MatchRow, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field.pipe(
      S.annotateKey({
        description: "The item field this row matches to a file column",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("MatchField"),
          opening: ColumnOpening.make({ width: O.some(220) })
        })
      })
    ),
    columnIndex: S.Option(S.Int).pipe(
      S.annotateKey({
        description: "The zero-based index of the matched file column; none when the field is unmatched"
      })
    ),
    fileColumn: S.String.pipe(
      S.annotateKey({
        title: "File column",
        description: "The file column matched to this field, or None when unmatched",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("MatchFileColumn"),
          opening: ColumnOpening.make({ width: O.some(270) })
        })
      })
    ),
    how: MatchHow.pipe(
      S.annotateKey({
        title: "Matched",
        description: "How this field got its file column: by its heading, by a person, or not matched",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("MatchHow"),
          opening: ColumnOpening.make({ width: O.some(190), listed: true })
        })
      })
    ),
    examples: S.Option(S.String).pipe(
      S.annotateKey({
        title: "Examples",
        description: "Up to three example values from the matched file column; none when unmatched or empty",
        dataTableColumn: ColumnAnnotation.make({
          opening: ColumnOpening.make({})
        })
      })
    )
  }).pipe(
    $I.annotate("MatchRow", {
      description: "One item field and its matched file column as the Match table reads it",
      dataTable: {
        columns: ["field", "fileColumn", "how", "examples"],
        opening: TableOpening.make({
          quickFacets: [PropertyApiName.make("how")],
          alwaysShown: [PropertyApiName.make("field")]
        })
      }
    })
  )
) {}

export declare namespace MatchRow {
  /**
   * `MatchRow` encoded: it is never sent, so this is the schema's own encoded side.
   *
   * @see {@link MatchRow} for the schema that checks fields such as `field` and `columnIndex`
   * @category models
   */
  export interface Encoded {
    readonly field: Field.Encoded
    readonly columnIndex: O.Option<number>
    readonly fileColumn: string
    readonly how: MatchHow.Encoded
    readonly examples: O.Option<string>
  }
}
