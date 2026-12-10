/**
 * A transaction-bound directory change, its current-membership guard, and its replay through the Access authority.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import type {
  SCIMIdentityResolution,
  SCIMIdentityResolutionContext,
  SCIMIdentityResolutionInput,
  SCIMOptions,
  SCIMProjectedUserState,
  SCIMTransactionContext
} from "@better-auth/scim"
import { scim } from "@better-auth/scim"
import type { BetterAuthPlugin } from "better-auth"
import { APIError } from "better-auth"
import { boolean, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import type { Pool } from "pg"

import { hook } from "@beep/better-auth/Hooks"
import { D1Binding } from "@beep/d1/D1"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import type { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { accessHandlers } from "@inventory/access-domain/Access.handlers"
import type { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import type { MemberDirectoryShape } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { MemberDirectoryD1 } from "./MemberDirectory.adapter.ts"

/**
 * The operator-approved link, its desired role and the last revision applied to D1.
 *
 * @category constants
 */
export const directoryLink = pgTable(
  "directoryLink",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    organizationId: text("organizationId").notNull(),
    externalId: text("externalId").notNull(),
    userId: text("userId").notNull(),
    memberId: text("memberId").notNull(),
    actorId: text("actorId").notNull(),
    active: boolean("active").notNull().default(true),
    desiredRole: text("desiredRole"),
    revision: integer("revision").notNull(),
    applied: integer("applied").notNull()
  },
  (link) => [
    uniqueIndex("directory_subject").on(link.connectionId, link.organizationId, link.externalId),
    uniqueIndex("directory_user").on(link.organizationId, link.userId),
    uniqueIndex("directory_member").on(link.organizationId, link.memberId)
  ]
)

/**
 * The plugin's database callback can access this app-owned record on its own active transaction.
 *
 * @category constants
 */
export const directoryRecords = {
  id: "inventory-directory-trial",
  schema: {
    directoryLink: {
      fields: {
        connectionId: { type: "string", required: true },
        organizationId: { type: "string", required: true },
        externalId: { type: "string", required: true },
        userId: { type: "string", required: true },
        memberId: { type: "string", required: true },
        actorId: { type: "string", required: true },
        active: { type: "boolean", required: true, defaultValue: true },
        desiredRole: { type: "string", required: false },
        revision: { type: "number", required: true },
        applied: { type: "number", required: true }
      }
    }
  }
} satisfies BetterAuthPlugin

type Link = typeof directoryLink.$inferSelect
const notBound = () => new APIError("FORBIDDEN", { message: "Directory identity has no approved organization binding" })

/**
 * The role a directory user's state requests. A missing or inactive assignment is held closed. Only the specifically
 * mapped group requests a role.
 */
const requestedRole = (input: SCIMProjectedUserState) =>
  input.active && A.some(input.grants, (grant) => grant.role === "viewer") ? "viewer" : null

/**
 * Only an operator-bound directory subject may link an existing account. Its email is never a lookup key.
 *
 * @category constants
 */
export const linkedDirectory: Pick<SCIMOptions, "identity" | "projection"> = {
  identity: {
    resolveUser: Effect.fnUntraced(
      function* (
        input: SCIMIdentityResolutionInput,
        { database }: SCIMIdentityResolutionContext
      ): Effect.fn.Return<SCIMIdentityResolution, APIError> {
        const external = yield* Effect.fromOption(O.fromUndefinedOr(input.resource.externalId)).pipe(
          Effect.mapError(notBound)
        )
        const link = yield* Effect.promise(() =>
          database.findOne<Link>({
            model: "directoryLink",
            where: [
              { field: "connectionId", value: input.connectionId },
              { field: "organizationId", value: input.provisioningDomainId },
              { field: "externalId", value: external }
            ]
          })
        )
        if (P.isNull(link)) return yield* Effect.fail(notBound())
        return { action: "link", userId: link.userId, profile: "preserve" } as const
      },
      (task) => hook(task)
    )
  },
  projection: {
    roles: {
      map: ({ source }) => (source.externalId === "inventory-viewers" ? ["viewer"] : []),
      exists: ({ role }) => role === "viewer"
    },
    reconcileUser: Effect.fnUntraced(
      function* (
        input: SCIMProjectedUserState,
        { database }: SCIMTransactionContext
      ): Effect.fn.Return<void, APIError> {
        const link = yield* Effect.promise(() =>
          database.findOne<Link>({
            model: "directoryLink",
            where: [
              { field: "userId", value: input.userId },
              { field: "organizationId", value: input.provisioningDomainId }
            ]
          })
        )
        if (P.isNull(link)) return yield* Effect.fail(notBound())
        const ours = A.every(input.sources, (source) => source.connectionId === link.connectionId)
        if (!ours) return yield* Effect.fail(notBound())
        const role = requestedRole(input)
        if (role === link.desiredRole && input.active === link.active) return
        const next = yield* Effect.promise(() =>
          database.incrementOne({
            model: "directoryLink",
            where: [
              { field: "id", value: link.id },
              { field: "revision", value: link.revision }
            ],
            increment: { revision: 1 },
            set: { desiredRole: role, active: input.active }
          })
        )
        if (P.isNull(next))
          return yield* Effect.fail(
            new APIError("CONFLICT", { message: "Directory binding changed during reconciliation" })
          )
      },
      (task) => hook(task)
    )
  }
}

/**
 * The trial's one directory connection: the Prairie organization, authenticated with `credential`.
 *
 * @category constants
 */
export const trialDirectoryConnection = (credential: Redacted.Redacted<string>): SCIMOptions["connections"] => [
  {
    id: "prairie-directory",
    provisioningDomainId: "org_prairie",
    credentials: [{ type: "bearer", id: "primary", token: Redacted.value(credential) }]
  }
]

/**
 * SCIM on the trial's directory, as one declaration: the plugin without its managed-connection tables (the one
 * connection is configured, never stored) and the app's own `directoryLink` record. SCIM needs native transactions,
 * so it runs on PostgreSQL only.
 *
 * @category constructors
 */
export const directoryPlugins = (credential: Redacted.Redacted<string>): AuthPluginDeclaration => {
  const plugin = scim({ ...linkedDirectory, connections: trialDirectoryConnection(credential) })
  const schema = Struct.omit(plugin.schema, [
    "scimManagedConnection",
    "scimManagedCredential",
    "scimManagedConnectionEvent"
  ])
  return {
    id: plugin.id,
    stores: PluginStores.Enum.Postgres,
    plugins: [{ ...plugin, schema }, directoryRecords],
    disabledPaths: []
  }
}

/**
 * The directory can hold a D1 authorization decision; only D1 supplies the member and role.
 *
 * @category layers
 */
export const trialDirectory = (connection: Effect.Effect<Pool, never, Scope.Scope>) =>
  Layer.effect(
    MemberDirectory,
    Effect.gen(function* () {
      const directory = yield* MemberDirectory
      const available = Effect.fnUntraced(function* ({
        member,
        userId
      }: {
        readonly member: Member
        readonly userId: O.Option<string>
      }): Effect.fn.Return<boolean, StorageUnavailable, Scope.Scope> {
        const pool = yield* connection
        const result = yield* Effect.tryPromise({
          try: () =>
            pool.query<{ readonly allowed: boolean }>(
              `SELECT NOT EXISTS (
        SELECT 1 FROM "directoryLink" WHERE "organizationId"=$1 AND ("memberId"=$2 OR "userId"=ANY($4::text[]))
        AND ("memberId" <> $2 OR (cardinality($4::text[]) > 0 AND "userId" <> ALL($4::text[]))
          OR NOT active OR revision <> applied OR "desiredRole" IS DISTINCT FROM $3)) AS allowed`,
              [member.organizationId, member.id, member.role, O.toArray(userId)]
            ),
          catch: () => StorageUnavailable.make({ during: "Read" })
        })
        return result.rows[0]?.allowed === true
      })
      const current = (userId: O.Option<string>) => (maybe: O.Option<Member>) =>
        O.match(maybe, {
          onNone: () => Effect.succeedNone,
          onSome: (member) =>
            available({ member, userId }).pipe(
              Effect.scoped,
              Effect.map((ok) => (ok ? O.some(member) : O.none<Member>()))
            )
        })
      const byId: MemberDirectoryShape["byId"] = directory.byId
      const organizationsOf: MemberDirectoryShape["organizationsOf"] = directory.organizationsOf
      const inOrganization: MemberDirectoryShape["inOrganization"] = directory.inOrganization
      const testAccounts: MemberDirectoryShape["testAccounts"] = directory.testAccounts
      const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("TrialDirectory.actorFor")((user) =>
        directory.actorFor(user).pipe(Effect.flatMap(current(O.some(user.userId))))
      )
      const stillIn: MemberDirectoryShape["stillIn"] = Effect.fn("TrialDirectory.stillIn")((member) =>
        directory.stillIn(member).pipe(Effect.flatMap(current(O.none())))
      )
      return MemberDirectory.of({ byId, organizationsOf, inOrganization, testAccounts, actorFor, stillIn })
    })
  ).pipe(Layer.provide(MemberDirectoryD1))

/**
 * Look up the linked D1 member under the directory actor. A removal replay may use its retained tombstone.
 *
 * @category programs
 */
const memberAlreadyRemoved = Effect.fn("Access.memberAlreadyRemoved")(function* (
  row: Link
): Effect.fn.Return<boolean, APIError, D1Binding> {
  const source = yield* D1Binding
  const member = yield* Effect.promise(() =>
    source
      .prepare(`SELECT who.userId, who.removedAt FROM member who
      JOIN member connection ON connection.organizationId=who.organizationId
      WHERE who.organizationId=? AND who.id=?
      AND connection.id=? AND connection.userId IS NULL AND connection.removedAt IS NULL`)
      .bind(row.organizationId, row.memberId, row.actorId)
      .first<{ readonly userId: string | null; readonly removedAt: string | null }>()
  )
  if (P.isNull(member)) return yield* Effect.fail(notBound())
  if (P.isNull(member.removedAt) && member.userId === row.userId) return false
  // The row is the retained tombstone. Deactivation skips a second removal; reactivation links it again.
  if (!P.isNull(member.removedAt) && P.isNull(member.userId)) return true
  return yield* Effect.fail(notBound())
})

/**
 * Link the retained membership back to its account. The role column stays as it was when the directory removed them.
 *
 * @category programs
 */
const relinkRemoved = Effect.fn("Access.relinkRemoved")(function* (
  row: Link
): Effect.fn.Return<void, APIError, D1Binding> {
  const source = yield* D1Binding
  const written = yield* Effect.tryPromise({
    try: () =>
      source
        .prepare(
          `UPDATE member SET userId=?, removedAt=NULL
          WHERE organizationId=? AND id=? AND userId IS NULL AND removedAt IS NOT NULL`
        )
        .bind(row.userId, row.organizationId, row.memberId)
        .run(),
    catch: () => notBound()
  })
  if (written.meta.changes !== 1) return yield* Effect.fail(notBound())
})

/** The directory connection, as a current member of the organization the intent names. */
const directoryActor = Effect.fn("Access.directoryActor")(function* (
  row: Link
): Effect.fn.Return<Member, APIError | StorageUnavailable, MemberDirectory> {
  const directory = yield* MemberDirectory
  return yield* directory
    .stillIn({
      id: MemberId.make(row.actorId),
      organizationId: OrganizationId.make(row.organizationId)
    })
    .pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.catchTag("NoSuchElementError", () => Effect.fail(notBound()))
    )
})

/** End the membership when the directory has deactivated or deleted the person. */
const closeMembership = Effect.fn("Access.closeMembership")(function* (input: {
  readonly row: Link
  readonly actor: Member
  readonly removed: boolean
}): Effect.fn.Return<
  void,
  APIError | StorageUnavailable | Forbidden | PersonNotFound | LastAdmin,
  PeopleStore | SecureRandom.SecureRandom
> {
  if (input.removed) return
  const member = MemberId.make(input.row.memberId)
  yield* accessHandlers.removePerson(member).pipe(Effect.provideService(CurrentActor, input.actor))
})

/**
 * A directory that marks the person active again links the same membership. The viewer grant, when the directory
 * still asserts it, is the ordinary role change. No grant leaves the stored role and withholds access until one arrives.
 */
const openMembership = Effect.fn("Access.openMembership")(function* (input: {
  readonly row: Link
  readonly actor: Member
  readonly removed: boolean
}): Effect.fn.Return<
  void,
  APIError | StorageUnavailable | Forbidden | PersonNotFound | LastAdmin,
  D1Binding | PeopleStore | SecureRandom.SecureRandom
> {
  if (input.removed) yield* relinkRemoved(input.row)
  const desiredRole = O.fromNullOr(input.row.desiredRole)
  if (O.isNone(desiredRole)) return
  if (desiredRole.value !== "viewer") return yield* Effect.fail(notBound())
  const member = MemberId.make(input.row.memberId)
  yield* accessHandlers
    .changeRole({ member, command: ChangeRole.make({ role: "viewer" }) })
    .pipe(Effect.provideService(CurrentActor, input.actor))
})

/**
 * Apply a durable intent by ID through the normal People operation. The Activity row and role change share its D1 batch.
 *
 * @category programs
 */
export const applyDirectoryIntent = Effect.fn("Access.applyDirectoryIntent")(function* (input: {
  readonly pool: Pool
  readonly bindingId: string
}): Effect.fn.Return<
  void,
  APIError | StorageUnavailable | Forbidden | PersonNotFound | LastAdmin,
  D1Binding | MemberDirectory | PeopleStore | SecureRandom.SecureRandom | Scope.Scope
> {
  const client = yield* Effect.acquireRelease(
    Effect.promise(() => input.pool.connect()),
    (connection) => Effect.sync(() => connection.release())
  )
  yield* Effect.acquireUseRelease(
    Effect.promise(() => client.query("BEGIN")),
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      APIError | StorageUnavailable | Forbidden | PersonNotFound | LastAdmin,
      D1Binding | MemberDirectory | PeopleStore | SecureRandom.SecureRandom
    > {
      const read = yield* Effect.promise(() =>
        client.query<Link>('SELECT * FROM "directoryLink" WHERE id=$1 FOR UPDATE', [input.bindingId])
      )
      const row = yield* Effect.fromOption(A.head(read.rows)).pipe(Effect.mapError(notBound))
      if (row.applied === row.revision) {
        yield* Effect.promise(() => client.query("COMMIT"))
        return
      }
      const removed = yield* memberAlreadyRemoved(row)
      const actor = yield* directoryActor(row)
      if (row.active) yield* openMembership({ row, actor, removed })
      else yield* closeMembership({ row, actor, removed })
      yield* Effect.promise(() => client.query('UPDATE "directoryLink" SET applied=revision WHERE id=$1', [row.id]))
      yield* Effect.promise(() => client.query("COMMIT"))
    }),
    (_, exit) =>
      Exit.match(exit, {
        onSuccess: () => Effect.void,
        onFailure: () => Effect.promise(() => client.query("ROLLBACK")).pipe(Effect.asVoid)
      })
  )
}, Effect.scoped)
