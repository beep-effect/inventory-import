/**
 * One changed value of an imported row as the activity view shows it: the file it came from, when, and who. The one
 * thing not to break: who decided it is a name for the screen, null for a value a rule applied.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Instant } from "@inventory/kernel/Text"
import { absentAsNone, nullAsNone } from "@inventory/kernel/Wire"

import { maxPart } from "../../Staging/Staged.read.ts"
import { ImportId } from "../../values/ImportId.id.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { Change } from "./Change.value.ts"

/** One changed value of an imported row as the activity view shows it: the file it came from, when, and who. */
export class ChangeRecord extends S.Opaque<ChangeRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportId.annotateKey({ description: "The import that wrote the value" }),
    fileName: S.String.annotateKey({ description: "That import's file" }),
    rowNumber: RowNumber.annotateKey({ description: "The row of the file, as Excel numbers it" }),
    part: S.Int.check(S.isBetween({ minimum: 1, maximum: maxPart })).pipe(
      absentAsNone({
        description:
          "Which of its row's items the value went into (1, 2, ...), when the row holds several; left out for a row that is one item"
      })
    ),
    sku: S.String.annotateKey({ description: "The SKU of the item the value went into" }),
    change: Change.pipe(
      S.annotateKey({ description: "The value that differs from the file, and how it came to stand" })
    ),
    decidedByName: S.String.pipe(
      nullAsNone({ description: "The member who accepted or typed it; null for a value a rule applied" })
    ),
    createdAt: Instant.pipe(S.annotateKey({ description: "When the import wrote it" })),
    takenBack: S.Boolean.annotateKey({
      description:
        "True when the import was taken back and the item this value went into was removed with it, or, for a stored item it replaced, put back as it was"
    })
  }).annotate({ identifier: "ChangeRecord", description: "One value an import wrote that differs from its file" })
) {}
/** `ChangeRecord` on the wire. */
export declare namespace ChangeRecord {
  export interface Encoded {
    readonly importId: string
    readonly fileName: string
    readonly rowNumber: number
    readonly part?: number
    readonly sku: string
    readonly change: Change.Encoded
    readonly decidedByName: string | null
    readonly createdAt: string
    readonly takenBack: boolean
  }
}
