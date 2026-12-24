/**
 * A staged file without its rows: name, sheet, columns and the reader's notes. The one thing not to break: it reads
 * every note a stored file has, so a file staged before `maxNotes` still opens.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { StagedColumn } from "../../values/StagedColumn.value.ts"
import { StagedTable } from "../Staged.read.ts"
import type { StagedNote } from "./StagedNote.value.ts"

const { rows: _rows, ...headFields } = StagedTable.fields

/**
 * A staged file without its rows: name, sheet, columns and the reader's notes
 *
 * **Details**
 *
 * A staged file without its rows: name, sheet, columns and the reader's notes. An upload sends it first and the rows
 * after it in chunks, and the server stores it beside the rows, so the rows never travel with it.
 *
 * @see {@link StagedHead.Encoded} for fields such as `fileName` and `kind`
 * @category models
 */
export class StagedHead extends S.Opaque<StagedHead, { readonly brand: unique symbol }>()(
  S.Struct(headFields).pipe(
    $I.annotate("StagedHead", {
      description: "A staged file without its rows: name, sheet, columns and the reader's notes"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace StagedHead {
  /**
   * `StagedHead` on the wire.
   *
   * @see {@link StagedHead} for the schema that checks fields such as `fileName` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly fileName: string
    readonly kind: "Csv" | "Xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}
