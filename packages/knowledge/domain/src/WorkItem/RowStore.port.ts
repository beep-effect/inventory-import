/**
 * Projection storage applies updates in stream order and ignores repeated positions. Every stream belongs to one
 * organization, and a read returns one organization's rows only.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * A stream update with the organization owning the stream, the event's position and its change to the stored rows;
 * a read of one organization's rows; storage that cannot be reached is a `StorageUnavailable`.
 *
 * @category models
 */
export interface RowStore<T> {
  readonly write: (change: {
    readonly organizationId: OrganizationId
    readonly stream: string
    readonly seq: number
    readonly update: (previous: O.Option<T>) => T
  }) => Effect.Effect<void, StorageUnavailable>
  readonly rows: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<T>, StorageUnavailable>
}
