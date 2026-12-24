/**
 * Everything one confirm will do: the import it confirms, and its rows, one per item of the file.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../internal/identity.ts"
import { PlannedRow } from "./PlannedRow.value.ts"

/**
 * What one confirm will do with each item of a file
 *
 * **Details**
 *
 * Everything one confirm will do: the import it confirms, and its rows, one per item of the file.
 *
 * @see {@link ConfirmPlan.Encoded} for the `draft` and `rows` fields
 * @category models
 */
export class ConfirmPlan extends S.Opaque<ConfirmPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    rows: S.Array(PlannedRow)
  }).pipe($I.annotate("ConfirmPlan", { description: "What one confirm will do with each item of a file" }))
) {
  static readonly is = S.is(this)
}
export declare namespace ConfirmPlan {
  /**
   * The `ConfirmPlan` shape as it is encoded.
   *
   * @see {@link ConfirmPlan} for the schema that checks the `draft` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly draft: string
    readonly rows: ReadonlyArray<PlannedRow.Encoded>
  }
}
