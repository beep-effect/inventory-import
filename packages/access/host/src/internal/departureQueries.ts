/**
 * Conditions shared by departure settlement and the final guarded batch.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { SQL } from "drizzle-orm"
import { and, eq, gt, sql } from "drizzle-orm"
import type { SQLiteTable } from "drizzle-orm/sqlite-core"

import { Drizzle } from "@beep/d1/Drizzle"

import type { DepartureRequest } from "@inventory/kernel/OrganizationRecords"

import { organizationDeparture } from "../OrganizationDeparture.table.ts"

/**
 * Only the holder of this confirmation's unexpired lease may proceed.
 *
 * @category predicates
 */
export const heldDeparture = ({
  request,
  holder
}: {
  readonly request: DepartureRequest.Encoded
  readonly holder: string
}) =>
  and(
    eq(organizationDeparture.organizationId, request.organizationId),
    eq(organizationDeparture.slug, request.slug),
    eq(organizationDeparture.holder, holder),
    gt(organizationDeparture.expiresAt, sql`unixepoch()`)
  )

/**
 * Count unresolved owners without returning any identifying data.
 *
 * @category constructors
 */
export const countUnresolved = ({ table, where }: { readonly table: SQLiteTable; readonly where: SQL | undefined }) =>
  Drizzle.statement({
    Request: S.Void,
    Result: S.Array(S.Struct({ total: S.Natural })),
    build: ({ db }) =>
      db
        .select({ total: sql<number>`count(*)`.as("total") })
        .from(table)
        .where(where)
  })
