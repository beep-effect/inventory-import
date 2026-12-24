/**
 * Delete the records of a confirmed, closed organization in one guarded D1 batch. All account
 * credentials, settings and account-level operator actions survive. The final foreign key cascade
 * removes teams, their members, invitations, role definitions and the departure request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { and, eq, gt, inArray, isNotNull, isNull, notExists, or, sql } from "drizzle-orm"

import type { Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { accessProjectionMarker } from "./AccessProjectionMarker.table.ts"
import { activity } from "./Activity.table.ts"
import { apikey } from "./Apikey.table.ts"
import { demoInvitation } from "./DemoInvitation.table.ts"
import { demoReturn } from "./DemoReturn.table.ts"
import { deviceCode } from "./DeviceCode.table.ts"
import { member } from "./Member.table.ts"
import { oauthAccessToken } from "./OauthAccessToken.table.ts"
import { oauthClient } from "./OauthClient.table.ts"
import { oauthConsent } from "./OauthConsent.table.ts"
import { oauthRefreshToken } from "./OauthRefreshToken.table.ts"
import { organization } from "./Organization.table.ts"
import { organizationDeparture } from "./OrganizationDeparture.table.ts"
import { organizationKeyConfigId, personalKeyConfigId } from "./OrganizationKeys.config.ts"
import { organizationRecord } from "./OrganizationRecord.table.ts"
import { organizationWriter } from "./OrganizationWriter.table.ts"
import { session } from "./Session.table.ts"
import { subscription } from "./Subscription.table.ts"
import { team } from "./Team.table.ts"
import { verification } from "./Verification.table.ts"
import { writeRefused } from "./internal/storage.ts"

// An empty scalar result would write NULL to a required column, rolling back the entire batch.
// No second request can clear someone else's work or sweep a list with outstanding rewrites.
const guard = Drizzle.statement({
  Request: S.Struct({ request: DepartureRequest, holder: S.NonEmptyString }),
  Result: NoRows,
  build: ({ db, request: { request, holder } }) => {
    const closed = db
      .select({ slug: organizationDeparture.slug })
      .from(organizationDeparture)
      .where(
        and(
          eq(organizationDeparture.organizationId, request.organizationId),
          eq(organizationDeparture.slug, request.slug),
          eq(organizationDeparture.holder, holder),
          gt(organizationDeparture.expiresAt, sql`unixepoch()`),
          notExists(
            db
              .select({ id: organizationWriter.ticket })
              .from(organizationWriter)
              .where(
                and(
                  eq(organizationWriter.organizationId, request.organizationId),
                  or(
                    gt(organizationWriter.stream, ""),
                    isNull(organizationWriter.admittedAt),
                    gt(organizationWriter.admittedAt, sql`unixepoch() - 3600`)
                  )
                )
              )
          ),
          notExists(
            db
              .select({ id: organizationRecord.instance })
              .from(organizationRecord)
              .where(
                and(
                  eq(organizationRecord.organizationId, request.organizationId),
                  sql`${organizationRecord.acknowledged}<2`
                )
              )
          )
        )
      )
    return db.insert(organizationWriter).values({ organizationId: request.organizationId, ticket: sql`(${closed})` })
  }
})

// CASE short-circuits on malformed JSON. An unreadable, absent or non-text owner is never a match.
const keyMetadata = sql<string>`CASE WHEN json_valid(${apikey.metadata}) THEN
  CASE WHEN json_type(${apikey.metadata})='text' THEN json_extract(${apikey.metadata},'$') ELSE ${apikey.metadata} END END`
const keyOwner = sql<string>`CASE WHEN json_valid(${keyMetadata}) THEN
  CASE WHEN json_type(${keyMetadata}, '$.organizationId') = 'text'
    THEN json_extract(${keyMetadata}, '$.organizationId') END END`
const missing = Drizzle.statement({
  Request: S.Void,
  Result: S.Array(S.Struct({ total: S.Natural })),
  build: ({ db }) =>
    db
      .select({ total: sql<number>`count(*)`.as("total") })
      .from(apikey)
      .where(
        and(
          eq(apikey.configId, personalKeyConfigId),
          or(
            isNull(keyOwner),
            sql`length(${keyOwner}) NOT BETWEEN 1 AND 64`,
            sql`instr(${keyOwner}, char(0)) > 0`,
            sql`${keyOwner} GLOB '*[^A-Za-z0-9_-]*'`
          )
        )
      )
})
const clearKeys = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) =>
    db
      .delete(apikey)
      .where(
        or(
          and(eq(apikey.configId, personalKeyConfigId), eq(keyOwner, request)),
          and(eq(apikey.configId, organizationKeyConfigId), eq(apikey.referenceId, request))
        )
      )
})

const forWorkspace = (id: string) => eq(sql<string>`'org_demo_' || ${demoInvitation.invitationId}`, id)

const retainSignIn = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) =>
    db.insert(demoReturn).select(
      db
        .select({
          userId: sql<string>`${demoInvitation.userId}`.as("userId"),
          origin: demoInvitation.origin,
          email: demoInvitation.email,
          digest: sql`NULL`.as("digest"),
          expiresAt: sql`NULL`.as("expiresAt"),
          resendAt: demoInvitation.resendAt
        })
        .from(demoInvitation)
        .where(and(forWorkspace(request), isNotNull(demoInvitation.userId)))
    )
})

const retireInvitation = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) => db.delete(demoInvitation).where(forWorkspace(request))
})

const clearSelection = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) =>
    db
      .update(session)
      .set({
        activeOrganizationId: sql`NULL`,
        activeTeamId: sql`NULL`
      })
      .where(eq(session.activeOrganizationId, request))
})
const clearTeam = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) =>
    db
      .update(session)
      .set({ activeTeamId: sql`NULL` })
      .where(
        inArray(session.activeTeamId, db.select({ id: team.id }).from(team).where(eq(team.organizationId, request)))
      )
})

const clearDevices = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) =>
    db
      .delete(deviceCode)
      .where(
        inArray(
          sql<string>`'device-org:' || ${deviceCode.deviceCode}`,
          db.select({ identifier: verification.identifier }).from(verification).where(eq(verification.value, request))
        )
      )
})
const clearApprovals = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) =>
    db.delete(verification).where(
      or(
        and(eq(verification.value, request), sql`instr(${verification.identifier}, 'device-org:') = 1`),
        sql`CASE WHEN json_valid(${verification.value}) THEN
          json_extract(${verification.value},'$.type')='authorization_code'
          AND json_type(${verification.value},'$.referenceId')='text'
          AND json_extract(${verification.value},'$.referenceId')=${request} END`
      )
    )
})

const grants = Effect.forEach(
  [oauthAccessToken, oauthRefreshToken, oauthConsent, oauthClient, subscription] as const,
  (table) =>
    Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) => db.delete(table).where(eq(table.referenceId, request))
    }),
  { concurrency: 1 }
)

const finish = Effect.forEach(
  [activity, accessProjectionMarker, organizationWriter] as const,
  (table) =>
    Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) => db.delete(table).where(eq(table.organizationId, request))
    }),
  { concurrency: 1 }
)

const clearRoster = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) => db.delete(member).where(eq(member.organizationId, request))
})

const remove = Drizzle.statement({
  Request: OrganizationId,
  Result: NoRows,
  build: ({ db, request }) => db.delete(organization).where(eq(organization.id, request))
})

/**
 * The caller supplies catalog and knowledge statements on the same database. Return the number of
 * personal keys whose metadata did not identify an organization. No key material leaves the database.
 *
 * @category constructors
 */
export const accessDeparture = Effect.gen(function* () {
  const { batch } = yield* D1
  const requireClosed = yield* guard
  const count = yield* missing
  const statements = [
    yield* retainSignIn,
    yield* retireInvitation,
    yield* clearKeys,
    yield* clearSelection,
    yield* clearTeam,
    yield* clearDevices,
    yield* clearApprovals,
    ...(yield* grants),
    ...(yield* finish),
    yield* clearRoster,
    yield* remove
  ]
  return Effect.fn("OrganizationRecords.sweep")(function* ({
    request,
    holder,
    children
  }: {
    readonly holder: string
    readonly request: DepartureRequest
    readonly children: ReadonlyArray<(id: OrganizationId) => Pending<NoRows>>
  }): Effect.fn.Return<number, StorageUnavailable> {
    const [, rows] = yield* batch([
      requireClosed({ request, holder }),
      count(undefined),
      ...A.map([...children, ...statements], (statement) => statement(request.organizationId))
    ]).pipe(writeRefused("OrganizationRecords.sweep"))
    return A.reduce(rows, 0, (total, row) => total + row.total)
  })
})
