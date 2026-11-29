/**
 * A staged file without its rows as an upload sends it, and the most notes one may carry. The one thing not to break:
 * the bound is where a head is written, not where one is read.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { StagedColumn } from "../../values/StagedColumn.value.ts"
import { StagedHead } from "./StagedHead.value.ts"
import { StagedNote } from "./StagedNote.value.ts"

/**
 * The most notes an upload may send with its file (`UploadHead`). A reader writes a few notes about the file and one
 * for each number format it could not show, which a workbook built to do so can have thousands of: staging keeps the
 * warnings first and says in one more how many it did not keep (`stageTable`), so a file is never refused for its
 * notes. A file staged before this bound keeps every note it has: `StagedHead` reads it without the bound.
 */
export const maxNotes = 1000

/**
 * A staged file without its rows as an upload sends it: a `StagedHead` with at most `maxNotes` notes. The bound is
 * where a head is written, not where one is read, so a file stored with more notes still opens.
 */
export class UploadHead extends S.Opaque<UploadHead, { readonly brand: unique symbol }>()(
  S.Struct({
    ...StagedHead.fields,
    notes: S.Array(StagedNote)
      .check(S.isMaxLength(maxNotes))
      .annotateKey({ description: `What the reader did, skipped or noticed: at most ${maxNotes} notes` })
  }).annotate({
    identifier: "UploadHead",
    description: `A staged file without its rows as an upload sends it: at most ${maxNotes} notes`
  })
) {}
/** `UploadHead` on the wire. */
export declare namespace UploadHead {
  export interface Encoded {
    readonly fileName: string
    readonly kind: "csv" | "xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}
