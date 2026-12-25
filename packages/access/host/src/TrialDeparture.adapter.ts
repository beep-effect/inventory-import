/**
 * The PostgreSQL side of departure. The browser edits the slug here, while D1 owns the roster.
 * Keep its lock while closing admission in D1. An exact retry may find this transaction already committed.
 *
 * **Details**
 *
 * decision: 2026-12-24-only-departure-deletes-the-organizations-auth-rows
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { Pool, PoolClient } from "pg"

import type { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
import { DepartureStatus, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { organizationKeyConfigId, personalKeyConfigId } from "./OrganizationKeys.config.ts"
import { closeAtTrial } from "./OrganizationRecords.adapter.ts"

const failed = () => StorageUnavailable.make({ during: "Write" })
type Connection = Effect.Effect<Pool, never, Scope.Scope>
const transaction =
  (connection: Connection) =>
  <Value>(use: (client: PoolClient) => Effect.Effect<Value, StorageUnavailable>) =>
    Effect.scoped(
      Effect.gen(function* () {
        const pool = yield* connection
        const client = yield* Effect.acquireRelease(
          Effect.tryPromise({ try: () => pool.connect(), catch: failed }),
          (opened) => Effect.sync(() => opened.release())
        )
        return yield* Effect.acquireUseRelease(
          Effect.tryPromise({ try: () => client.query("BEGIN"), catch: failed }),
          () => use(client),
          (_, exit) =>
            Effect.tryPromise({
              try: () => client.query(Exit.isSuccess(exit) ? "COMMIT" : "ROLLBACK"),
              catch: failed
            }).pipe(Effect.asVoid)
        )
      })
    )

const lockedSlug = ({ client, request }: { readonly client: PoolClient; readonly request: DepartureRequest }) =>
  Effect.tryPromise({
    try: () =>
      client.query<{ readonly slug: string }>("SELECT slug FROM organization WHERE id=$1 FOR UPDATE", [
        request.organizationId
      ]),
    catch: failed
  }).pipe(Effect.map(({ rows }) => O.map(A.head(rows), (row) => row.slug)))

// Never cast arbitrary metadata directly. A missing or invalid owner stays available for investigation.
const removeKeys = ({ client, request }: { readonly client: PoolClient; readonly request: DepartureRequest }) =>
  Effect.tryPromise({
    try: () =>
      client.query<{ readonly missing: number }>(
        `
      WITH decoded AS (
        SELECT id, CASE WHEN pg_input_is_valid(metadata,'jsonb') THEN
          CASE WHEN jsonb_typeof(metadata::jsonb)='string' THEN metadata::jsonb #>> '{}' ELSE metadata END END AS metadata
        FROM apikey WHERE "configId" = $2
      ), personal AS (
        SELECT id, CASE WHEN pg_input_is_valid(metadata, 'jsonb') THEN
          CASE WHEN jsonb_typeof(metadata::jsonb -> 'organizationId') = 'string'
            THEN metadata::jsonb ->> 'organizationId' END END AS owner
        FROM decoded
      ), removed AS (
        DELETE FROM apikey WHERE ("configId" = $3 AND "referenceId" = $1)
          OR ("configId" = $2 AND id IN (SELECT id FROM personal WHERE owner = $1))
      )
      SELECT count(*)::integer AS missing FROM personal
      WHERE owner IS NULL OR owner !~ '^[A-Za-z0-9_-]{1,64}$'`,
        [request.organizationId, personalKeyConfigId, organizationKeyConfigId]
      ),
    catch: failed
  }).pipe(
    Effect.flatMap(({ rows }) => A.head(rows).pipe(Effect.fromOption, Effect.mapError(failed))),
    Effect.map((row) => row.missing)
  )

const cleanup = [
  'UPDATE session SET "activeTeamId"=NULL WHERE "activeTeamId" IN (SELECT id FROM team WHERE "organizationId"=$1)',
  'UPDATE session SET "activeOrganizationId"=NULL, "activeTeamId"=NULL WHERE "activeOrganizationId"=$1',
  `DELETE FROM "deviceCode" WHERE 'device-org:' || "deviceCode" IN (SELECT identifier FROM verification WHERE value=$1)`,
  `DELETE FROM verification WHERE (value=$1 AND starts_with(identifier, 'device-org:'))
    OR CASE WHEN pg_input_is_valid(value,'jsonb') THEN value::jsonb ->> 'type'='authorization_code'
      AND jsonb_typeof(value::jsonb -> 'referenceId')='string' AND value::jsonb ->> 'referenceId'=$1 END`,
  'DELETE FROM "oauthAccessToken" WHERE "referenceId"=$1',
  'DELETE FROM "oauthRefreshToken" WHERE "referenceId"=$1',
  'DELETE FROM "oauthConsent" WHERE "referenceId"=$1',
  'DELETE FROM "oauthClient" WHERE "referenceId"=$1',
  'DELETE FROM subscription WHERE "referenceId"=$1',
  'DELETE FROM "heldDirectoryChange" WHERE "organizationId"=$1',
  'DELETE FROM "directoryLink" WHERE "organizationId"=$1',
  'UPDATE "scimSubject" SET "profileSourceId"=NULL WHERE "profileSourceId" IN (SELECT id FROM "scimUser" WHERE "provisioningDomainId"=$1)',
  'DELETE FROM "scimProjectionGrant" WHERE "provisioningDomainId"=$1',
  'DELETE FROM "scimGroup" WHERE "provisioningDomainId"=$1',
  'DELETE FROM "scimUser" WHERE "provisioningDomainId"=$1',
  'DELETE FROM "scimIdentityTombstone" WHERE "provisioningDomainId"=$1',
  'DELETE FROM "scimConnectionBinding" WHERE "provisioningDomainId"=$1',
  // Better Auth's domain challenge uses the provider id, even after its seven-day expiry.
  `WITH removed AS (DELETE FROM "ssoProvider" WHERE "organizationId"=$1 RETURNING "providerId")
    DELETE FROM verification WHERE identifier IN (SELECT '_better-auth-token-' || "providerId" FROM removed)`,
  'DELETE FROM member WHERE "organizationId"=$1',
  "DELETE FROM organization WHERE id=$1"
]

interface TrialRemoval {
  readonly reason: (request: DepartureRequest) => Effect.Effect<DepartureStatus, StorageUnavailable>
  readonly close: (request: DepartureRequest) => Effect.Effect<boolean, StorageUnavailable>
  readonly sweep: {
    (
      renew: Effect.Effect<void, StorageUnavailable>
    ): (request: DepartureRequest) => Effect.Effect<number, StorageUnavailable>
    (
      request: DepartureRequest,
      renew: Effect.Effect<void, StorageUnavailable>
    ): Effect.Effect<number, StorageUnavailable>
  }
}

/**
 * Only the operator coordinator supplies a connection. Never use a stale D1 slug on a trial stage.
 *
 * @category constructors
 */
export const trialDeparture = Effect.fn("trialDeparture")(function* (
  connection: Connection
): Effect.fn.Return<TrialRemoval, never, OrganizationRecords | Effect.Services<typeof closeAtTrial>> {
  const records = yield* OrganizationRecords
  const confirm = yield* closeAtTrial
  const locked = transaction(connection)
  const close = (request: DepartureRequest) =>
    locked(
      Effect.fnUntraced(function* (client: PoolClient): Effect.fn.Return<boolean, StorageUnavailable> {
        const current = yield* lockedSlug({ client, request })
        if (O.isNone(current)) return yield* records.closed(request)
        if (current.value !== request.slug) return false
        yield* confirm(request)
        return yield* records.closed(request)
      })
    )
  const sweep: TrialRemoval["sweep"] = dual(
    2,
    (request: DepartureRequest, renew: Effect.Effect<void, StorageUnavailable>) =>
      locked(
        Effect.fnUntraced(function* (client: PoolClient): Effect.fn.Return<number, StorageUnavailable> {
          const current = yield* lockedSlug({ client, request })
          yield* renew
          if (!(yield* records.closed(request))) return yield* failed()
          if (O.isSome(current) && current.value !== request.slug) return yield* failed()
          const missing = yield* removeKeys({ client, request })
          yield* Effect.forEach(
            cleanup,
            (statement) =>
              Effect.tryPromise({ try: () => client.query(statement, [request.organizationId]), catch: failed }),
            { concurrency: 1, discard: true }
          )
          yield* renew
          return missing
        })
      )
  )
  const reason = (request: DepartureRequest) =>
    locked(
      Effect.fnUntraced(function* (client: PoolClient): Effect.fn.Return<DepartureStatus, StorageUnavailable> {
        const current = yield* lockedSlug({ client, request })
        if (O.isNone(current)) return yield* records.reason(request)
        return DepartureStatus.make({ reason: current.value === request.slug ? "BusyWriter" : "WrongSlug" })
      })
    )
  return { reason, close, sweep }
})
