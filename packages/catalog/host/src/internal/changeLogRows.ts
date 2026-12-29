/**
 * The stored rows of `changeLogEntry` and `changeLogHead`. Triggers on `itemRow` write both, so an entry's `fields`
 * and `sku` are read as text here and decoded apart: a record this code cannot read must not hide the entry.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ComparisonChangeKind } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "./identity.ts"

/** A row of `changeLogEntry` under its stored names. */
class ChangeLogEntryRecord extends S.Opaque<ChangeLogEntryRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    position: LogPosition.annotateKey({ description: "Where the change stands among those of every organization" }),
    organizationId: OrganizationId.annotateKey({ description: "Organization whose item changed" }),
    previousPosition: LogPosition.annotateKey({
      description: "The position of the same organization's change before this one; 0 for the first"
    }),
    kind: ComparisonChangeKind.annotateKey({ description: "Whether the item is stored or gone after the change" }),
    fields: S.OptionFromNullOr(S.String).annotateKey({ description: "An upsert's item record, as `itemRow` holds it" }),
    sku: S.OptionFromNullOr(S.String).annotateKey({ description: "A delete's SKU, as the record gone had it" })
  }).pipe($I.annotate("ChangeLogEntryRecord", { description: "The stored row of changeLogEntry" }))
) {}

/** A row of `changeLogHead` under its stored names. */
class ChangeLogHeadRecord extends S.Opaque<ChangeLogHeadRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ScopeHead.fields,
    acknowledged: LogPosition.annotateKey({ description: "The last position the copy confirmed; 0 before the first" })
  }).pipe($I.annotate("ChangeLogHeadRecord", { description: "The stored row of changeLogHead" }))
) {}

/**
 * The stored row of each table of the change log, by its stored name.
 *
 * @category constants
 */
export const changeLogRows = {
  changeLogEntry: ChangeLogEntryRecord,
  changeLogHead: ChangeLogHeadRecord
}
