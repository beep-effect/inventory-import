/**
 * What the catalog takes a model call for, as the allowance counts it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What a model call of the catalog is for: a table view, an import's suggestions, or a score for one fix
 *
 * **Details**
 *
 * Each score uses its own call from the same daily allowance as the view and suggestion calls.
 *
 * @see {@link CatalogModelPurpose.Encoded} for the purpose sent to the allowance
 * @category models
 */
export const CatalogModelPurpose = LiteralKit(["View", "Suggest", "Score"]).pipe(
  $I.annotate("CatalogModelPurpose", {
    description:
      "What a model call of the catalog is for: a table view, an import's suggestions, or a score for one fix"
  })
)
export type CatalogModelPurpose = typeof CatalogModelPurpose.Type
export declare namespace CatalogModelPurpose {
  /**
   * The catalog model call's purpose on the wire.
   *
   * @see {@link CatalogModelPurpose} for the schema that reads the purpose
   * @category models
   */
  export type Encoded = "View" | "Suggest" | "Score"
}
