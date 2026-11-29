/**
 * Everything one confirm will do: the import it confirms, and its rows, one per item of the file.
 *
 * @packageDocumentation
 */
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as S from "effect/Schema"
import { PlannedRow } from "./PlannedRow.value.ts"

/** Everything one confirm will do: the import it confirms, and its rows, one per item of the file. */
export class ConfirmPlan extends S.Opaque<ConfirmPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    rows: S.Array(PlannedRow)
  }).annotate({ identifier: "ConfirmPlan", description: "What one confirm will do with each item of a file" })
) {}
/** `ConfirmPlan` as it is encoded. */
export declare namespace ConfirmPlan {
  export interface Encoded {
    readonly draft: string
    readonly rows: ReadonlyArray<PlannedRow.Encoded>
  }
}
