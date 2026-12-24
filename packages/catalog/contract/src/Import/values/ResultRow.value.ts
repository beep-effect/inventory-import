/**
 * One row of the Result table: an import row's outcome as the table reads it, and the table Result opens with, as an
 * annotation on the row.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { ColumnAnnotation } from "@beep/table-schema/TableAnnotations"
import { CellName, ColumnDrawing, ColumnOpening, TableOpening } from "@beep/table-schema/TableDefinition"

import { $I } from "../../internal/identity.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { OutcomeKind } from "./OutcomeKind.value.ts"

// A column drawn by a cell the Result screen registers under `name`.
const drawnBy = (name: string) => ColumnDrawing.cases.Cell.make({ name: CellName.make(name) })

/**
 * One row of an import result as the Result table reads it
 *
 * **Details**
 *
 * Built in the browser from a `RowOutcome`, never sent. The annotation is the table Result opens with: the item's
 * name, its outcome status, the reason it was already there or not imported, its SKU and its Excel row number (with
 * its split part when the row held several items), in that order, the status a quick filter and the name always shown.
 *
 * @see {@link ResultRow.Encoded} for fields such as `id` and `part`
 * @category models
 */
export class ResultRow extends S.Opaque<ResultRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's key in the import result, never shown" })),
    part: S.Option(S.Int).pipe(
      S.annotateKey({
        description:
          "Which of its row's items this is (1, 2, ...), when the row holds several; none for a row that is one item"
      })
    ),
    name: S.String.pipe(
      S.annotateKey({
        description: "The row's name as the file gave it",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("ResultName"),
          opening: ColumnOpening.make({ width: O.some(300) })
        })
      })
    ),
    status: OutcomeKind.pipe(
      S.annotateKey({
        description: "What the confirm did with this row",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("ResultStatus"),
          opening: ColumnOpening.make({ width: O.some(140), listed: true })
        })
      })
    ),
    reason: S.Option(S.String).pipe(
      S.annotateKey({
        description: "Why the row was already there or not imported, and who left it out when someone did",
        dataTableColumn: ColumnAnnotation.make({
          opening: ColumnOpening.make({})
        })
      })
    ),
    sku: S.String.pipe(
      S.annotateKey({
        title: "SKU",
        description: "The item's SKU as the file gave it",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("ResultSku"),
          opening: ColumnOpening.make({ width: O.some(190) })
        })
      })
    ),
    row: RowNumber.pipe(
      S.annotateKey({
        description: "The row as Excel numbers it, with its part when the row held several items",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("ResultRowNumber"),
          opening: ColumnOpening.make({ width: O.some(80) })
        })
      })
    )
  }).pipe(
    $I.annotate("ResultRow", {
      description: "One row of an import result as the Result table reads it",
      dataTable: {
        columns: ["name", "status", "reason", "sku", "row"],
        opening: TableOpening.make({
          quickFacets: [PropertyApiName.make("status")],
          alwaysShown: [PropertyApiName.make("name")]
        })
      }
    })
  )
) {}

export declare namespace ResultRow {
  /**
   * `ResultRow` encoded: it is never sent, so this is the schema's own encoded side.
   *
   * @see {@link ResultRow} for the schema that checks fields such as `id` and `part`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly part: O.Option<number>
    readonly name: string
    readonly status: OutcomeKind.Encoded
    readonly reason: O.Option<string>
    readonly sku: string
    readonly row: RowNumber.Encoded
  }
}
