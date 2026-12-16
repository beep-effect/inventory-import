/**
 * The marker a catalog projection leaves for each event it applied, and the condition every one of its writes is
 * under: the event's marker is not there yet. So an event handed twice writes once.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"

import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { markerKey, unmarked as unmarkedIn } from "@beep/d1/ProjectionMarker"

import { projectionMarker } from "../ProjectionMarker.table.ts"

/**
 * One projection's event, where it is in its stream and the organization it is kept under.
 *
 * @category models
 */
type MarkedEvent = {
  readonly organizationId: string
  readonly place: { readonly stream: string; readonly seq: number }
}

/**
 * The condition that a catalog projection has not yet applied an event: no marker of it for the event in
 * `projectionMarker`.
 *
 * @category predicates
 */
export const unmarked = ({
  db,
  projection,
  at
}: {
  readonly db: DrizzleBuilders
  readonly projection: string
  readonly at: MarkedEvent
}): SQL => unmarkedIn({ db, table: projectionMarker, projection, at })

/**
 * The insert of a projection's marker for an event, kept under `key` (the import or the item the event wrote); a
 * marker already there is left as it is.
 *
 * @category constructors
 */
export const marking = ({
  db,
  projection,
  at,
  key
}: {
  readonly db: DrizzleBuilders
  readonly projection: string
  readonly at: MarkedEvent
  readonly key: string
}) =>
  db
    .insert(projectionMarker)
    .values({
      organizationId: at.organizationId,
      projection,
      stream: at.place.stream,
      seq: at.place.seq,
      importId: key
    })
    .onConflictDoNothing({ target: markerKey(projectionMarker) })
