/**
 * What the catalog takes a model call for, as the allowance counts it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What a model call of the catalog is for: a table view, or suggestions for an import
 *
 * **Details**
 *
 * What the catalog takes a model call for: reading a table request, or suggesting for an import.
 *
 * @category models
 */
export const CatalogModelPurpose = LiteralKit(["View", "Suggest"]).pipe(
  $I.annotate("CatalogModelPurpose", {
    description: "What a model call of the catalog is for: a table view, or suggestions for an import"
  })
)
export type CatalogModelPurpose = typeof CatalogModelPurpose.Type
export declare namespace CatalogModelPurpose {
  /**
   * The `CatalogModelPurpose` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "View" | "Suggest"
}
