/**
 * One import open for review, as the first screen lists it so a person can continue or remove it. The one thing not to
 * break: nothing here is worked out from the rows of the file, so the list stays cheap however large the files are, and
 * it says nothing of how many rows are left to decide. That count is read with the import itself.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { ImportId } from "../../values/ImportId.id.ts"
import { SeenChange } from "../Press.payload.ts"
import { ImportEvent } from "./ImportEvent.value.ts"

/**
 * One import open for review, so a person can continue or remove it
 *
 * **Details**
 *
 * The file, who loaded it and when, and all that a removal needs: whether it can go, what is said of it first, and the
 * change the press names. `change` was read before `history`, so a removal never names a change newer than the history
 * the person was told of.
 *
 * @see {@link OpenImportLine.Encoded} for fields such as `id` and `fileName`
 * @category models
 */
export class OpenImportLine extends S.Opaque<OpenImportLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId.annotateKey({ description: "The import's id: its review is at `/?import=<id>&step=review`" }),
    fileName: S.String.annotateKey({ description: "The file it came from", examples: ["items_messy.csv"] }),
    startedBy: personName("Who uploaded the file"),
    createdAt: Instant.pipe(S.annotateKey({ description: "When the upload finished and the import began" })),
    rowCount: S.Natural.annotateKey({ description: "Data rows the file was uploaded with", examples: [200] }),
    change: SeenChange.annotateKey({
      description: "The import's last change as this line has it: send it as `seen` with a removal",
      examples: [3]
    }),
    history: S.Array(ImportEvent).annotateKey({
      description: "Every confirm and take-back of this import, oldest first: empty while it was never confirmed"
    }),
    itemsStored: S.Boolean.annotateKey({
      description: "Whether an item this import created is stored now. While one is, the import cannot be removed"
    })
  }).pipe(
    $I.annotate("OpenImportLine", {
      description: "One import open for review, so a person can continue or remove it"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace OpenImportLine {
  /**
   * `OpenImportLine` on the wire.
   *
   * @see {@link OpenImportLine} for the schema that checks fields such as `id` and `fileName`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly startedBy: string
    readonly createdAt: string
    readonly rowCount: number
    readonly change: number
    readonly history: ReadonlyArray<ImportEvent.Encoded>
    readonly itemsStored: boolean
  }
}
