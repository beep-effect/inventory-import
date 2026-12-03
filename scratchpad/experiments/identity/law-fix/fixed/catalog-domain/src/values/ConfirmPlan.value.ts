/**
 * Everything one confirm will do: the import it confirms, and its rows, one per item of the file.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../internal/identity.ts"
import { PlannedRow } from "./PlannedRow.value.ts"

/** Everything one confirm will do: the import it confirms, and its rows, one per item of the file. */
export class ConfirmPlan extends S.Opaque<ConfirmPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    rows: S.Array(PlannedRow)
  }).pipe($I.annotate("ConfirmPlan", { description: "What one confirm will do with each item of a file" }))
) {}
/** `ConfirmPlan` on the wire. */
export declare namespace ConfirmPlan {
  export interface Encoded {
    readonly draft: string
    readonly rows: ReadonlyArray<PlannedRow.Encoded>
  }
}
