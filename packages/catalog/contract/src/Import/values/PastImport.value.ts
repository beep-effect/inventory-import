/**
 * One import that was confirmed at least once, as a list shows it so the person can open its result again. The one
 * thing not to break: `items` is counted from the stored items themselves.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { ImportId } from "../../values/ImportId.id.ts"
import { ImportStatus } from "./ImportStatus.value.ts"

/**
 * One import that was confirmed at least once, so its result can be opened again
 *
 * **Details**
 *
 * One import that was confirmed at least once, as a list shows it so the person can open its result again: the file,
 * who confirmed it last and when, and how many of its items are stored now, counted from the items themselves.
 *
 * @see {@link PastImport.Encoded} for fields such as `id` and `fileName`
 * @category models
 */
export class PastImport extends S.Opaque<PastImport, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId.annotateKey({ description: "The import's id: its result is at `/?import=<id>&step=result`" }),
    fileName: S.String.annotateKey({ description: "The file it came from", examples: ["items_messy.csv"] }),
    rowCount: S.Natural.annotateKey({ description: "The rows of the file", examples: [200] }),
    status: ImportStatus.annotateKey({
      description:
        "imported: confirmed and in force; takenBack: its last confirm was taken back; open: confirmed once, then opened again to finish the rows it left out"
    }),
    confirmedByName: personName("Who confirmed it last"),
    confirmedAt: Instant.pipe(S.annotateKey({ description: "When it was confirmed last" })),
    items: S.Natural.annotateKey({
      description: "How many items in the system came from this import now, counted from the stored items",
      examples: [155]
    }),
    notImported: S.Natural.annotateKey({ description: "Rows its last confirm did not import", examples: [45] })
  }).pipe(
    $I.annotate("PastImport", {
      description: "One import that was confirmed at least once, so its result can be opened again"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace PastImport {
  /**
   * `PastImport` on the wire.
   *
   * @see {@link PastImport} for the schema that checks fields such as `id` and `fileName`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly rowCount: number
    readonly status: ImportStatus.Encoded
    readonly confirmedByName: string
    readonly confirmedAt: string
    readonly items: number
    readonly notImported: number
  }
}
