/**
 * What the copy of the inventory needs from the inventory itself: the log of its changes, and the stored items a new
 * copy starts from. The D1 adapter is in `catalog-host`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import type { ScopeHead, SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import type { LogPage } from "./values/LogPage.value.ts"

/**
 * What the change log does.
 *
 * @category services
 */
export interface ChangeLogShape {
  /** Up to `take` organizations that have a log, by id, after the one `after` names. */
  readonly organizations: (asked: {
    readonly after: O.Option<OrganizationId>
    readonly take: number
  }) => Effect.Effect<ReadonlyArray<OrganizationId>, StorageUnavailable>
  /** Where the organization's log stands. None when it has none. */
  readonly head: (organizationId: OrganizationId) => Effect.Effect<O.Option<ScopeHead>, StorageUnavailable>
  /**
   * Where the organization's log stands. An organization that never stored an item has no log yet: this makes one, at
   * position 0. Opening an open log changes nothing. None, and no log made, when the organization does not exist or
   * exists no more. Whether it exists is asked in the same step that makes the log.
   */
  readonly open: (organizationId: OrganizationId) => Effect.Effect<O.Option<ScopeHead>, StorageUnavailable>
  /**
   * The head, and up to `take` entries after the position, oldest first, all read at one moment. None when the
   * organization has no log. An entry that cannot be decoded is answered in its place and never skipped.
   */
  readonly read: (asked: {
    readonly organizationId: OrganizationId
    readonly after: LogPosition
    readonly take: number
  }) => Effect.Effect<O.Option<LogPage>, StorageUnavailable>
  /**
   * Notes that the copy holds every change up to the head's position. The note only moves forward. One that names
   * another source, or a position past the log's own, changes nothing.
   */
  readonly acknowledge: (reached: ScopeHead) => Effect.Effect<void, StorageUnavailable>
  /** Removes up to `take` of the organization's oldest acknowledged entries, and says how many it removed. */
  readonly prune: (asked: {
    readonly organizationId: OrganizationId
    readonly take: number
  }) => Effect.Effect<number, StorageUnavailable>
  /**
   * Up to `take` stored items in the order of their SKUs, after the item whose SKU `after` gives. Two pages are
   * two moments: a change between them is in the log.
   */
  readonly scan: (asked: {
    readonly organizationId: OrganizationId
    readonly after: O.Option<string>
    readonly take: number
  }) => Effect.Effect<ReadonlyArray<ItemFields>, StorageUnavailable | UnreadableItem>
  /** The head with the count and digest of the stored items, all read at one moment. None when there is no log. */
  readonly cut: (
    organizationId: OrganizationId
  ) => Effect.Effect<O.Option<SourceCut>, StorageUnavailable | UnreadableItem>
}

/**
 * The inventory's own record of what changed, in the order it was committed.
 *
 * **Gotchas**
 *
 * Every read names one organization. The log is shared, so an answer that held another organization's entry would
 * put its items in the wrong copy.
 *
 * @category services
 */
export class ChangeLog extends Context.Service<ChangeLog, ChangeLogShape>()($I.id("ChangeLog")) {}
