/**
 * The rebuildable copy of the inventory that prepared browsers read from. The PostgreSQL adapter is in
 * `catalog-host`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import type { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import type { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import type { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import type { ApplyOutcome } from "./values/ApplyOutcome.value.ts"
import type { CopyProgress } from "./values/CopyProgress.value.ts"

/**
 * What the copy does.
 *
 * @category services
 */
export interface ComparisonCopyShape {
  /** Up to `take` organizations the copy holds anything of, by id, after the one `after` names. */
  readonly organizations: (asked: {
    readonly after: O.Option<OrganizationId>
    readonly take: number
  }) => Effect.Effect<ReadonlyArray<OrganizationId>, StorageUnavailable>
  /** The build that takes the organization's changes: the unfinished one when there is one, else the published one. */
  readonly progress: (organizationId: OrganizationId) => Effect.Effect<O.Option<CopyProgress>, StorageUnavailable>
  /**
   * Starts an empty build at the head's position, under a generation no build had before. It replaces an unfinished
   * build and removes its items. The published build keeps its items, stays readable and takes no more changes.
   */
  readonly begin: (build: {
    readonly generation: ComparisonGenerationId
    readonly head: ScopeHead
  }) => Effect.Effect<void, StorageUnavailable>
  /**
   * Stores a page of items in the build that is being filled. With `last` the build is full and takes changes from
   * then on. False, and nothing stored, when that build is not being filled.
   */
  readonly fill: (page: {
    readonly organizationId: OrganizationId
    readonly generation: ComparisonGenerationId
    readonly items: ReadonlyArray<ItemFields>
    readonly last: boolean
  }) => Effect.Effect<boolean, StorageUnavailable>
  /**
   * Makes one change and moves the build's position to it, both or neither. The change is made only when its previous
   * position is where the build stands. One at or before that place is a duplicate, any other is a gap, and both
   * change nothing. Removing an item the build does not hold still moves the position.
   */
  readonly apply: (input: {
    readonly generation: ComparisonGenerationId
    readonly change: ComparisonChange
  }) => Effect.Effect<ApplyOutcome, StorageUnavailable>
  /**
   * What the build that takes changes holds now, its count and digest worked out from the stored rows. None while it
   * is being filled.
   */
  readonly contents: (
    organizationId: OrganizationId
  ) => Effect.Effect<O.Option<CoverageMarker>, StorageUnavailable | UnreadableItem>
  /**
   * Publishes the marker beside the items, and removes the build published before it, in one step. False, and nothing
   * published, when the build has moved from the marker's position, is still being filled or was replaced.
   */
  readonly publish: (marker: CoverageMarker) => Effect.Effect<boolean, StorageUnavailable>
  /** The marker published last. None when no build was ever published. */
  readonly published: (organizationId: OrganizationId) => Effect.Effect<O.Option<CoverageMarker>, StorageUnavailable>
  /** Removes everything the copy holds of the organization. Removing nothing is no failure. */
  readonly drop: (organizationId: OrganizationId) => Effect.Effect<void, StorageUnavailable>
}

/**
 * A copy of each organization's stored items, built from the change log and never written to by a person.
 *
 * **Details**
 *
 * A build has a generation. While a new one is filled the published one stays as it is, so a reader never sees rows
 * of two builds.
 *
 * **Gotchas**
 *
 * The copy holds every value `ItemFields` allows and gives it back unchanged. A name or a description may hold a NUL
 * or an unpaired surrogate. PostgreSQL's `jsonb` refuses both and its `text` cannot hold either as it is. The JSON
 * of `ItemFields.FromJson` writes both as escapes, which a `text` column holds. A SKU can hold neither.
 *
 * @category services
 */
export class ComparisonCopy extends Context.Service<ComparisonCopy, ComparisonCopyShape>()($I.id("ComparisonCopy")) {}
