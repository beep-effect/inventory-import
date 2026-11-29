/**
 * What the catalog takes a model call for, as the allowance counts it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** What the catalog takes a model call for: reading a table request, or suggesting for an import. */
export const CatalogModelPurpose = LiteralKit(["view", "suggest"]).annotate({
  identifier: "CatalogModelPurpose",
  description: "What a model call of the catalog is for: a table view, or suggestions for an import"
})
/** The decoded value of `CatalogModelPurpose`. */
export type CatalogModelPurpose = typeof CatalogModelPurpose.Type
/** `CatalogModelPurpose` on the wire. */
export declare namespace CatalogModelPurpose {
  export type Encoded = "view" | "suggest"
}
