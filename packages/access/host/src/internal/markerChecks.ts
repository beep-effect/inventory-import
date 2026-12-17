/**
 * The column checks of `accessProjectionMarker`, derived from the schema of its stored row.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { checksForRow } from "@beep/d1/ViolationRules"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "./identity.ts"

/**
 * The stored projection name that identifies a `MemberRows` marker.
 *
 * @category constants
 */
export const memberRowsProjection = "MemberRows"

/** A row of `accessProjectionMarker` under its stored names. */
class AccessProjectionMarkerRow extends S.Opaque<AccessProjectionMarkerRow, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Organization that owns the row" })),
    projection: S.String.pipe(S.annotateKey({ description: "Projection that applied the event" })),
    stream: S.String.pipe(S.annotateKey({ description: "Event stream holding the event applied" })),
    seq: S.Int.pipe(S.annotateKey({ description: "The event's number within its stream" }))
  }).pipe($I.annotate("AccessProjectionMarkerRow", { description: "The stored row of accessProjectionMarker" }))
) {}

/**
 * The checks of `accessProjectionMarker`'s columns, one per column, derived by {@link checksForRow} from its row's
 * schema.
 *
 * @category constructors
 */
export const markerChecks = checksForRow({ table: "accessProjectionMarker", row: AccessProjectionMarkerRow })
