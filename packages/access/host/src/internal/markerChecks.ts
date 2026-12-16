/**
 * The column checks of `accessProjectionMarker`, derived from the schema of its stored row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { columnChecks, encodedRules } from "@beep/d1/ViolationRules"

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
 * The checks of `accessProjectionMarker`'s columns, one per column, read from its row's schema.
 *
 * @category constructors
 */
export const markerChecks = (columns: R.ReadonlyRecord<string, AnySQLiteColumn>) =>
  columnChecks(
    A.map(
      encodedRules({ table: "accessProjectionMarker", columns: R.values(columns), row: AccessProjectionMarkerRow }),
      Result.getOrThrow
    )
  )
