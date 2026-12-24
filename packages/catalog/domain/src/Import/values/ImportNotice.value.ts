/**
 * Final counts after the import writes its items or finishes its take-back.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * The counts after an import writes or takes back its items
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
    created: S.Natural.annotateKey({ description: "New items stored" }),
    updated: S.Natural.annotateKey({ description: "Stored items replaced" }),
    already: S.Natural.annotateKey({ description: "Rows already present in the catalog" }),
    notImported: S.Natural.annotateKey({ description: "Rows left out after item writes" })
  },
  ImportTakenBack: {
    confirmedAt: Instant.pipe(S.annotateKey({ description: "When the recipient confirmed the import" })),
    removed: S.Natural.annotateKey({ description: "Created items removed" }),
    restored: S.Natural.annotateKey({ description: "Replacements put back" }),
    kept: S.Natural.annotateKey({ description: "Created items retained after later edits" }),
    keptReplaced: S.Natural.annotateKey({ description: "Replacements retained after later edits" })
  }
}).pipe($I.annotate("ImportNotice", { description: "The counts after an import writes or takes back its items" }))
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
    /** The counts after the writes finished.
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
      readonly confirmedAt: string
      readonly removed: number
      readonly restored: number
      readonly kept: number
      readonly keptReplaced: number
    }
  }
  /** Both notices as the sender receives them.
   *
   * @see {@link ImportNotice} for how the schema reads each completion and checks its counts
   * @category models
   */
  export type Encoded = ImportIn.Encoded | ImportTakenBack.Encoded
}
