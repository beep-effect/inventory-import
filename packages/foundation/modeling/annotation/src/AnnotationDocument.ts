/**
 * The keyed tables of a serialized annotation document.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A keyed table of an annotation document.
 *
 * **Details**
 *
 * Duplicate-key diagnostics identify the table by its JSON property name.
 *
 * **Example** (Recognize a table name)
 *
 * ```ts
 * import { DocumentTable } from "@beep/annotation/AnnotationDocument"
 * import * as S from "effect/Schema"
 *
 * S.is(DocumentTable)("anchors") // => true
 * S.is(DocumentTable)("text") // => false
 * ```
 *
 * @category models
 */
// literal-case: these are property names in the upstream annotation document JSON format.
export const DocumentTable = LiteralKit(["anchors", "annotations", "attribution"]).pipe(
  $I.annotate("DocumentTable", { description: "A keyed table of an annotation document." })
)

export type DocumentTable = typeof DocumentTable.Type

export declare namespace DocumentTable {
  /**
   * JSON property name identifying the keyed table.
   *
   * @category models
   */
  export type Encoded = "anchors" | "annotations" | "attribution"
}
