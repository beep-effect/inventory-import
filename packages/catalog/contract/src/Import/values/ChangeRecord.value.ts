/**
 * One changed value of an imported row as the activity view shows it: the file it came from, when, and who. The one
 * thing not to break: who decided it is a name for the screen, null for a value a rule applied.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { absentAsNone, nullAsNone } from "@beep/schema/Wire"

import { Instant } from "@inventory/kernel/Text"

import { maxPart } from "../../Staging/Staged.read.ts"
import { $I } from "../../internal/identity.ts"
import { ImportId } from "../../values/ImportId.id.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { Change, ChangeHowWords } from "./Change.value.ts"

/**
 * One value an import wrote that differs from its file
 *
 * **Details**
 *
 * One changed value of an imported row as the activity view shows it: the file it came from, when, and who.
 *
 * @see {@link ChangeRecord.Encoded} for fields such as `importId` and `fileName`
 * @category models
 */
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
    recordedHow: ChangeHowWords.pipe(
      absentAsNone({ description: "Original English wording on a historical change" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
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
  }).pipe($I.annotate("ChangeRecord", { description: "One value an import wrote that differs from its file" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace ChangeRecord {
  /**
   * `ChangeRecord` on the wire.
   *
   * @see {@link ChangeRecord} for the schema that checks fields such as `importId` and `fileName`
   * @category models
   */
  export interface Encoded {
    readonly importId: string
    readonly fileName: string
    readonly rowNumber: number
    readonly part?: number
    readonly sku: string
    readonly recordedHow?: ChangeHowWords.Encoded
    readonly change: Change.Encoded
    readonly decidedByName: string | null
    readonly createdAt: string
    readonly takenBack: boolean
  }
}
