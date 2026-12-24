/**
 * A completed import or take-back as its organization can read it outside the app.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { OrganizationId } from "@inventory/kernel/Ids"

import { SkuKey, Version } from "../../Item/ItemText.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportNotice } from "./ImportNotice.value.ts"
import { ItemKeptReason } from "./TakeBackWalk.value.ts"

/**
 * The identity of one completed import operation
 *
 * **Details**
 *
 * The change number of the press that led to this completed operation, scoped to its import and owner.
 *
 * @see {@link CatalogueKey.Encoded} for the three fields that stay identical on redelivery
 * @category models
 */
export class CatalogueKey extends S.Opaque<CatalogueKey, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    change: Change.check(S.isGreaterThan(0)).annotateKey({ description: "The confirm or take-back change" })
  }).pipe($I.annotate("CatalogueKey", { description: "The identity of one completed import operation" }))
) {}
export declare namespace CatalogueKey {
  /**
   * The identity supplied on every attempt.
   *
   * @see {@link CatalogueKey} for the checked key
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly importId: ImportId.Encoded
    readonly change: Change.Encoded
  }
}

const write = {
  version: Version,
  fields: ItemFields.toWrite.annotateKey({ description: "Exactly the fields the item accepted" })
}
const target = {
  sku: SkuKey,
  after: Version.annotateKey({ description: "The imported version the walk tried to undo" })
}

/**
 * One item written or reached by the walk
 *
 * **Details**
 *
 * One successful write in file order or one outcome in walk order. Only an imported write has a
 * payload. A kept item never contributes the values another person has since given it.
 *
 * @see {@link CatalogueAction.Encoded} for the fields allowed in the file
 * @category models
 */
export const CatalogueAction = S.TaggedUnion({
  Created: write,
  Updated: write,
  Removed: target,
  Restored: { ...target, version: Version.annotateKey({ description: "The version the walk restored" }) },
  Kept: { ...target, why: ItemKeptReason }
}).pipe($I.annotate("CatalogueAction", { description: "One item written or reached by the walk" }))
export type CatalogueAction = typeof CatalogueAction.Type
export declare namespace CatalogueAction {
  /**
   * The item values or the identity of the write reached by the walk.
   *
   * @see {@link CatalogueAction} for how an action is read
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Created"; readonly version: Version.Encoded; readonly fields: ItemFields.Encoded }
    | { readonly _tag: "Updated"; readonly version: Version.Encoded; readonly fields: ItemFields.Encoded }
    | { readonly _tag: "Removed"; readonly sku: SkuKey.Encoded; readonly after: Version.Encoded }
    | {
        readonly _tag: "Restored"
        readonly sku: SkuKey.Encoded
        readonly after: Version.Encoded
        readonly version: Version.Encoded
      }
    | {
        readonly _tag: "Kept"
        readonly sku: SkuKey.Encoded
        readonly after: Version.Encoded
        readonly why: ItemKeptReason.Encoded
      }
}

const confirmedCounts = ({
  result,
  actions
}: {
  readonly result: ImportNotice.ImportIn
  readonly actions: ReadonlyArray<CatalogueAction>
}) =>
  actions.length === result.created + result.updated &&
  A.filter(actions, CatalogueAction.guards.Created).length === result.created &&
  A.filter(actions, CatalogueAction.guards.Updated).length === result.updated

const counted = ({
  result,
  actions
}: {
  readonly result: ImportNotice
  readonly actions: ReadonlyArray<CatalogueAction>
}) => {
  if (ImportNotice.guards.ImportIn(result)) return confirmedCounts({ result, actions })
  const kept = A.filter(actions, CatalogueAction.guards.Kept)
  return (
    actions.length === result.removed + result.restored + result.kept + result.keptReplaced &&
    A.filter(actions, CatalogueAction.guards.Removed).length === result.removed &&
    A.filter(actions, CatalogueAction.guards.Restored).length === result.restored &&
    A.filter(kept, (action) => action.why === "CreatedChangedSince").length === result.kept &&
    A.filter(kept, (action) => action.why === "ReplacedChangedSince").length === result.keptReplaced
  )
}

/**
 * The final result and the item changes that account for it
 *
 * **Details**
 *
 * The result and its ordered item changes. Repeated SKUs stay separate. A zero-write confirmation
 * has its own change number and an empty list.
 *
 * @see {@link CatalogueEntry.Encoded} for the history file
 * @category models
 */
export class CatalogueEntry extends S.Opaque<CatalogueEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    key: CatalogueKey,
    result: ImportNotice,
    actions: S.Array(CatalogueAction).annotateKey({ description: "Items in file or walk order" })
  })
    .check(S.makeFilter(counted, { expected: "one action per recorded write or take-back outcome" }))
    .pipe($I.annotate("CatalogueEntry", { description: "The final result and the item changes that account for it" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace CatalogueEntry {
  /**
   * The complete file stored under one change, including a confirmation that wrote no items.
   *
   * @see {@link CatalogueEntry} for the count check
   * @category models
   */
  export interface Encoded {
    readonly key: CatalogueKey.Encoded
    readonly result: ImportNotice.Encoded
    readonly actions: ReadonlyArray<CatalogueAction.Encoded>
  }
}
