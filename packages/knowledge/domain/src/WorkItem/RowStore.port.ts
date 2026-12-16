/**
 * Projection storage applies updates in stream order and ignores repeated positions.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

/**
 * A stream update with the event's position and its change to the stored rows.
 *
 * @category models
 */
export interface RowStore<T> {
  readonly write: (change: {
    readonly stream: string
    readonly seq: number
    readonly update: (previous: O.Option<T>) => T
  }) => Effect.Effect<void>
  readonly rows: Effect.Effect<ReadonlyArray<T>>
}
