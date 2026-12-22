/**
 * Event counts at confirmation and take-back, before asynchronous item writes settle.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The counts recorded when a member confirms or takes back an import
 *
 * **Details**
 *
 * The two events count different changes. A confirmation counts new and updated rows and a
 * reversal distinguishes items kept after an edit from replacements that could be restored.
 *
 * @see {@link ImportNotice.Encoded} for the two wire shapes
 * @category models
 */
export const ImportNotice = S.TaggedUnion({
  ImportIn: {
    created: S.Natural.annotateKey({ description: "Rows confirmed as new items" }),
    updated: S.Natural.annotateKey({ description: "Rows confirmed as replacements" }),
    already: S.Natural.annotateKey({ description: "Rows already present in the catalog" }),
    notImported: S.Natural.annotateKey({ description: "Rows left out at confirmation" })
  },
  ImportTakenBack: {
    removed: S.Natural.annotateKey({ description: "Created items marked for removal" }),
    restored: S.Natural.annotateKey({ description: "Replacements marked to be put back" }),
    kept: S.Natural.annotateKey({ description: "Created items retained after later edits" }),
    keptReplaced: S.Natural.annotateKey({ description: "Replacements retained after later edits" })
  }
}).pipe(
  $I.annotate("ImportNotice", { description: "The counts recorded when a member confirms or takes back an import" })
)
export type ImportNotice = typeof ImportNotice.Type
export declare namespace ImportNotice {
  /** The confirmed counts.
   *
   * @category models
   */
  export type ImportIn = Extract<ImportNotice, { readonly _tag: "ImportIn" }>
  /** The fields delivered after a confirmation.
   *
   * @category models
   */
  export namespace ImportIn {
    /** The counts the member confirmed.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ImportIn"
      readonly created: number
      readonly updated: number
      readonly already: number
      readonly notImported: number
    }
  }
  /** The reversed counts.
   *
   * @category models
   */
  export type ImportTakenBack = Extract<ImportNotice, { readonly _tag: "ImportTakenBack" }>
  /** The fields delivered after a take-back.
   *
   * @category models
   */
  export namespace ImportTakenBack {
    /** The counts of removed, restored and retained items.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ImportTakenBack"
      readonly removed: number
      readonly restored: number
      readonly kept: number
      readonly keptReplaced: number
    }
  }
  /** Both notices as the sender receives them.
   *
   * @category models
   */
  export type Encoded = ImportIn.Encoded | ImportTakenBack.Encoded
}
