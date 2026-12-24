/**
 * Access's table files against the database the migrations build, on local D1 from {@link D1Test.layer}:
 * {@link declaredShape} must match {@link D1Test.storedShape} (columns with their types, NOT NULL, defaults and primary
 * key; foreign keys with their actions; indexes with their parts, order and collation; unique constraints; checks),
 * read from SQLite itself; a declaration that says anything else is told apart; and one row of each table goes in
 * through a Drizzle-built write and comes back through a Drizzle-built read, decoded by its row schema, its `date` and
 * `bigint` columns included.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { eq } from "drizzle-orm"
import type { AnySQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import { getTableConfig, index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"
import { declaredShape } from "@beep/d1/DrizzleShape"
import { IndexPart } from "@beep/d1/StoredTable"
import { readerTags } from "@beep/locale/LocaleTag"

import { accessProjectionMarker } from "@inventory/access-host/AccessProjectionMarker.table"
import { account } from "@inventory/access-host/Account.table"
import { activity } from "@inventory/access-host/Activity.table"
import { StoredActivity } from "@inventory/access-host/AuditTrailStoreD1"
import { demoInvitation } from "@inventory/access-host/DemoInvitation.table"
import { demoReturn } from "@inventory/access-host/DemoReturn.table"
import { deviceCode } from "@inventory/access-host/DeviceCode.table"
import { invitation } from "@inventory/access-host/Invitation.table"
import { jwks } from "@inventory/access-host/Jwks.table"
import { member } from "@inventory/access-host/Member.table"
import { oauthAccessToken } from "@inventory/access-host/OauthAccessToken.table"
import { oauthClient } from "@inventory/access-host/OauthClient.table"
import { oauthClientAssertion } from "@inventory/access-host/OauthClientAssertion.table"
import { oauthClientResource } from "@inventory/access-host/OauthClientResource.table"
import { oauthConsent } from "@inventory/access-host/OauthConsent.table"
import { oauthRefreshToken } from "@inventory/access-host/OauthRefreshToken.table"
import { oauthResource } from "@inventory/access-host/OauthResource.table"
import { operatorActivity } from "@inventory/access-host/OperatorActivity.table"
import { organization } from "@inventory/access-host/Organization.table"
import { organizationDeparture } from "@inventory/access-host/OrganizationDeparture.table"
import { organizationRecord } from "@inventory/access-host/OrganizationRecord.table"
import { organizationWriter } from "@inventory/access-host/OrganizationWriter.table"
import { passkey } from "@inventory/access-host/Passkey.table"
import { rateLimit } from "@inventory/access-host/RateLimit.table"
import { session } from "@inventory/access-host/Session.table"
import { subscription } from "@inventory/access-host/Subscription.table"
import { user } from "@inventory/access-host/User.table"
import { verification } from "@inventory/access-host/Verification.table"
import { ActivityId, MemberId, OrganizationId, TraceId, UserId } from "@inventory/kernel/Ids"

import {
  AuthAccountRow,
  InvitationRow,
  MemberRow,
  OperatorActionRow,
  OrganizationRow,
  RateLimitRow,
  SessionRow,
  UserRow,
  VerificationRow
} from "../src/internal/authRows.ts"

const app = new URL("../../../../apps/inventory/", import.meta.url)
const Database = D1Test.layer(D1TestOptions.make({ migrations: new URL("migrations/", app) }))

/** Every table access owns in the database, in the order a row of each can be written. */
const accessTables: ReadonlyArray<SQLiteTable> = [
  organization,
  organizationDeparture,
  organizationRecord,
  organizationWriter,
  user,
  demoReturn,
  demoInvitation,
  passkey,
  member,
  accessProjectionMarker,
  session,
  account,
  verification,
  invitation,
  rateLimit,
  operatorActivity,
  activity,
  jwks,
  oauthClient,
  oauthResource,
  oauthClientResource,
  oauthRefreshToken,
  oauthAccessToken,
  oauthConsent,
  oauthClientAssertion,
  subscription,
  deviceCode
]

layer(Database, { timeout: "60 seconds" })("access's tables on the database the migrations build", (it) => {
  it.effect(
    "looks up a session by token and the earliest membership in index order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const plan = { Request: S.String, Result: S.Struct({ detail: S.String }) }
      const sessionPlan = yield* SqlSchema.findAll({
        ...plan,
        execute: (token) => sql`EXPLAIN QUERY PLAN SELECT * FROM session WHERE token = ${token} LIMIT 1`
      })("fixture-token")
      const memberPlan = yield* SqlSchema.findAll({
        ...plan,
        execute: (id) => sql`EXPLAIN QUERY PLAN
          SELECT organizationId FROM member WHERE userId = ${id} ORDER BY createdAt LIMIT 1`
      })("fixture-user")
      expect(A.map(sessionPlan, (step) => step.detail)).toEqual([
        expect.stringMatching(/SEARCH session USING INDEX .* \(token=\?\)/)
      ])
      expect(A.map(memberPlan, (step) => step.detail)).toEqual([
        expect.stringContaining("SEARCH member USING INDEX member_userId_createdAt_idx")
      ])
    })
  )

  it.effect(
    "each declares exactly what is stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError, SqlClient.SqlClient> {
      yield* Effect.forEach(
        accessTables,
        Effect.fnUntraced(function* (table): Effect.fn.Return<void, D1Error | S.SchemaError, SqlClient.SqlClient> {
          const declared = yield* declaredShape(table)
          const stored = yield* D1Test.storedShape(declared.table)
          expect(declared.table).toBe(stored.table)
          expect(declared.columns).toEqual(stored.columns)
          expect(declared.foreignKeys).toEqual(stored.foreignKeys)
          expect(declared.indexes).toEqual(stored.indexes)
          expect(declared.uniques).toEqual(stored.uniques)
          expect(declared.withoutRowid).toBe(stored.withoutRowid)
          expect(declared.checks).toEqual(stored.checks)
        }),
        { concurrency: 1, discard: true }
      )
    })
  )

  it.effect(
    "reads the stored parts a declaration could get wrong",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error, SqlClient.SqlClient> {
      const users = yield* D1Test.storedShape("user")
      expect(
        A.map(users.indexes, (found) => [
          found.name,
          found.unique,
          A.map(
            found.parts,
            IndexPart.match({
              Column: (part) => ["column", part.name],
              Expression: (part) => ["expression", part.sql]
            })
          )
        ])
      ).toEqual([
        ["user_email_lower_idx", false, [["expression", "lower(email)"]]],
        ["user_username_unique", true, [["column", "username"]]]
      ])
      const activities = yield* D1Test.storedShape("activity")
      expect(A.map(activities.columns, (column) => [column.name, column.primaryKey])).toEqual([
        ["id", 2],
        ["organizationId", 1],
        ["actorId", 0],
        ["actorName", 0],
        ["action", 0],
        ["detail", 0],
        ["agent", 0],
        ["createdAt", 0],
        ["reference", 0],
        ["fact", 0],
        ["operator", 0],
        ["pressId", 0]
      ])
      expect(A.sort(A.getSomes(A.map(activities.checks, (check) => check.name)), Str.Order)).toEqual(
        A.sort(
          [
            "activity_id_encoded",
            "activity_organizationId_encoded",
            "activity_actorId_encoded",
            "activity_actorName_encoded",
            "activity_action_encoded",
            "activity_detail_encoded",
            "activity_agent_encoded",
            "activity_createdAt_encoded",
            "activity_reference_encoded",
            "activity_fact_encoded",
            "activity_operator_encoded",
            "activity_pressId_encoded",
            "activity_reference_trace"
          ],
          Str.Order
        )
      )
      const members = yield* D1Test.storedShape("member")
      expect(A.map(members.uniques, (unique) => unique.columns)).toEqual([["organizationId", "id"]])
      expect(
        A.map(members.foreignKeys, (key) => [key.columns, key.foreignTable, key.foreignColumns, key.onDelete])
      ).toEqual([
        [["organizationId"], "organization", ["id"], "NO ACTION"],
        [["userId"], "user", ["id"], "CASCADE"]
      ])
    })
  )

  it.effect(
    "tells apart a declaration that leaves out an index, changes a type or drops NOT NULL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError, SqlClient.SqlClient> {
      const stored = yield* D1Test.storedShape("verification")
      const noIndex = sqliteTable("verification", {
        id: text("id").primaryKey(),
        identifier: text("identifier").notNull(),
        value: text("value").notNull(),
        expiresAt: text("expiresAt").notNull(),
        createdAt: text("createdAt").notNull(),
        updatedAt: text("updatedAt")
      })
      const declared = yield* declaredShape(noIndex)
      expect(declared).not.toEqual(stored)
      expect(declared.indexes).toEqual([])
      expect(A.map(declared.columns, (column) => [column.type, column.notNull])).not.toEqual(
        A.map(stored.columns, (column) => [column.type, column.notNull])
      )
      const renamedIndex = sqliteTable(
        "verification",
        {
          id: text("id").primaryKey(),
          identifier: text("identifier").notNull(),
          value: text("value").notNull(),
          expiresAt: text("expiresAt").notNull(),
          createdAt: text("createdAt").notNull(),
          updatedAt: text("updatedAt").notNull()
        },
        (t) => [index("verification_identifier").on(t.identifier)]
      )
      expect(A.map((yield* declaredShape(renamedIndex)).indexes, (found) => found.name)).toEqual([
        "verification_identifier"
      ])
    })
  )
})

/** The moments every row of the round trip holds. */
const at = "2026-11-13T00:00:00.000Z"
const later = "2026-11-20T00:00:00.000Z"

const organizationRow = OrganizationRow.make({
  id: OrganizationId.make("org_round"),
  name: "Round Trip Co.",
  slug: "round-trip",
  logo: O.none(),
  createdAt: DateTime.makeUnsafe(at),
  metadata: O.some('{"plan":"test"}'),
  defaultLanguage: O.some(readerTags.mexicanSpanish),
  stripeCustomerId: O.none()
})
const userRow = UserRow.make({
  id: UserId.make("usr_round"),
  name: "Rhea Round",
  username: O.none(),
  email: Redacted.make("rhea@round.test"),
  emailVerified: true,
  image: O.none(),
  createdAt: DateTime.makeUnsafe(at),
  updatedAt: DateTime.makeUnsafe(later),
  language: O.some(readerTags.spanish),
  timeZone: O.none(),
  role: O.none(),
  banned: O.none(),
  banReason: O.none(),
  banExpires: O.none(),
  stripeCustomerId: O.none()
})
const memberRow = MemberRow.make({
  id: MemberId.make("mem_round"),
  organizationId: organizationRow.id,
  userId: O.some(userRow.id),
  name: "Rhea Round",
  role: "admin",
  definedRole: O.none(),
  createdAt: DateTime.makeUnsafe(at),
  removedAt: O.none()
})
const sessionRow = SessionRow.make({
  id: "ses_round",
  expiresAt: DateTime.makeUnsafe(later),
  token: Redacted.make("token-round"),
  createdAt: DateTime.makeUnsafe(at),
  updatedAt: DateTime.makeUnsafe(at),
  ipAddress: O.some("203.0.113.7"),
  userAgent: O.none(),
  userId: userRow.id,
  activeOrganizationId: O.some(organizationRow.id),
  activeTeamId: O.none(),
  impersonatedBy: O.none(),
  impersonatorName: O.none()
})
const accountRow = AuthAccountRow.make({
  id: "acc_round",
  accountId: "usr_round",
  providerId: "credential",
  userId: userRow.id,
  accessToken: O.none(),
  refreshToken: O.none(),
  idToken: O.none(),
  accessTokenExpiresAt: O.some(DateTime.makeUnsafe(later)),
  refreshTokenExpiresAt: O.none(),
  scope: O.none(),
  password: O.some(Redacted.make("salt:hash")),
  createdAt: DateTime.makeUnsafe(at),
  updatedAt: DateTime.makeUnsafe(at)
})
const verificationRow = VerificationRow.make({
  id: "ver_round",
  identifier: Redacted.make("reset-password:rhea"),
  value: Redacted.make("a-value"),
  expiresAt: DateTime.makeUnsafe(later),
  createdAt: DateTime.makeUnsafe(at),
  updatedAt: DateTime.makeUnsafe(at)
})
const operatorActionRow = OperatorActionRow.make({
  id: "opa_round",
  operatorId: "usr_round",
  operatorName: "Casey Operator",
  memberId: "usr_member",
  memberName: "Dana Member",
  action: "SignedInAs",
  createdAt: DateTime.makeUnsafe(at)
})
const invitationRow = InvitationRow.make({
  id: "inv_round",
  organizationId: organizationRow.id,
  email: Redacted.make("new@round.test"),
  role: O.some("viewer"),
  status: "pending",
  expiresAt: DateTime.makeUnsafe(later),
  createdAt: DateTime.makeUnsafe(at),
  inviterId: userRow.id,
  teamId: O.none()
})
const rateLimitRow = RateLimitRow.make({
  id: "rl_round",
  key: "203.0.113.7/sign-in/email",
  count: 3,
  lastRequest: DateTime.makeUnsafe(1_763_000_000_123)
})
const activityRow = StoredActivity.make({
  fact: O.none(),
  id: ActivityId.make("5f0c8a52-1b7e-4c11-9a1f-0d6c2e9b7a31"),
  organizationId: organizationRow.id,
  actorId: memberRow.id,
  actorName: "Rhea Round",
  action: "Changed a role",
  detail: "Made Rhea an admin",
  agent: O.none(),
  operator: O.none(),
  pressId: O.none(),
  reference: O.some(TraceId.make("0123456789abcdef0123456789abcdef")),
  createdAt: DateTime.makeUnsafe(at)
})

/**
 * One row through Drizzle and back: written by an insert built by {@link Drizzle.statement} and run through {@link D1},
 * read by id with {@link Drizzle.query}, each decoded by `Row`.
 */
const roundTrip = Effect.fnUntraced(function* <
  Row extends S.Top & { readonly Encoded: Record<string, unknown> }
>(trip: {
  readonly Row: Row
  readonly table: SQLiteTable
  readonly key: AnySQLiteColumn
  readonly row: Row["Type"]
  readonly id: string
}): Effect.fn.Return<
  ReadonlyArray<Row["Type"]>,
  D1Error | S.SchemaError,
  D1 | Drizzle | Row["EncodingServices"] | Row["DecodingServices"]
> {
  const encoded = S.toEncoded(trip.Row).ast
  expect(
    SchemaAST.isObjects(encoded) &&
      A.sort(
        A.map(encoded.propertySignatures, (p) => String(p.name)),
        Str.Order
      )
  ).toEqual(
    A.sort(
      A.map(getTableConfig(trip.table).columns, (column) => column.name),
      Str.Order
    )
  )
  const d1 = yield* D1
  const insert = yield* Drizzle.statement({
    Request: trip.Row,
    Result: NoRows,
    build: ({ request, db }) => db.insert(trip.table).values(request)
  })
  yield* d1.run(insert(trip.row))
  const read = SqlSchema.findAll({
    Request: S.String,
    Result: trip.Row,
    execute: (id) => Drizzle.query((db) => db.select().from(trip.table).where(eq(trip.key, id)))
  })
  return yield* read(trip.id)
})

layer(Database, { timeout: "60 seconds" })("one row of each access table through Drizzle", (it) => {
  it.effect(
    "goes in and comes back decoded as it went in, its dates as ISO text and its bigint as a number",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError,
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const back = yield* Effect.all(
        {
          organization: roundTrip({
            Row: OrganizationRow,
            table: organization,
            key: organization.id,
            row: organizationRow,
            id: "org_round"
          }),
          user: roundTrip({ Row: UserRow, table: user, key: user.id, row: userRow, id: "usr_round" }),
          member: roundTrip({ Row: MemberRow, table: member, key: member.id, row: memberRow, id: "mem_round" }),
          session: roundTrip({ Row: SessionRow, table: session, key: session.id, row: sessionRow, id: "ses_round" }),
          account: roundTrip({
            Row: AuthAccountRow,
            table: account,
            key: account.id,
            row: accountRow,
            id: "acc_round"
          }),
          verification: roundTrip({
            Row: VerificationRow,
            table: verification,
            key: verification.id,
            row: verificationRow,
            id: "ver_round"
          }),
          invitation: roundTrip({
            Row: InvitationRow,
            table: invitation,
            key: invitation.id,
            row: invitationRow,
            id: "inv_round"
          }),
          rateLimit: roundTrip({
            Row: RateLimitRow,
            table: rateLimit,
            key: rateLimit.id,
            row: rateLimitRow,
            id: "rl_round"
          }),
          operatorActivity: roundTrip({
            Row: OperatorActionRow,
            table: operatorActivity,
            key: operatorActivity.id,
            row: operatorActionRow,
            id: "opa_round"
          }),
          activity: roundTrip({
            Row: StoredActivity,
            table: activity,
            key: activity.id,
            row: activityRow,
            id: activityRow.id
          })
        },
        { concurrency: 1 }
      )
      expect(back).toEqual({
        organization: [organizationRow],
        user: [userRow],
        member: [memberRow],
        session: [sessionRow],
        account: [accountRow],
        verification: [verificationRow],
        invitation: [invitationRow],
        rateLimit: [rateLimitRow],
        operatorActivity: [operatorActionRow],
        activity: [activityRow]
      })
      // `toEqual` passes on any two Redacted values, so each secret and email is compared opened.
      const opened = (value: Redacted.Redacted<string>) => Redacted.value(value)
      expect([
        A.map(back.user, (row) => opened(row.email)),
        A.map(back.session, (row) => opened(row.token)),
        A.map(back.account, (row) => O.map(row.password, opened)),
        A.map(back.verification, (row) => [opened(row.identifier), opened(row.value)]),
        A.map(back.invitation, (row) => opened(row.email)),
        A.map(back.rateLimit, (row) => DateTime.toEpochMillis(row.lastRequest))
      ]).toEqual([
        ["rhea@round.test"],
        ["token-round"],
        [O.some("salt:hash")],
        [["reset-password:rhea", "a-value"]],
        ["new@round.test"],
        [1_763_000_000_123]
      ])
      const sql = yield* SqlClient.SqlClient
      const stored =
        yield* sql`SELECT typeof(createdAt) AS createdAt, createdAt AS text FROM "user" WHERE id = 'usr_round'
        UNION ALL SELECT typeof(lastRequest), lastRequest FROM rateLimit WHERE id = 'rl_round'`
      expect(stored).toEqual([
        { createdAt: "text", text: at },
        { createdAt: "integer", text: 1_763_000_000_123 }
      ])
    })
  )
})
