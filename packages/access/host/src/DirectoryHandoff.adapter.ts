/**
 * {@link linkedDirectory} reconciles SCIM identities with operator-approved links.
 * {@link captureDirectoryIntent} records proposed directory changes for admin review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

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

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { hook } from "@beep/better-auth/Hooks"

import {
  HeldDirectoryChange,
  HeldDirectoryKey
} from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import type { LockedLink } from "./HeldDirectoryChanges.adapter.ts"
import { holdDirectoryChange, lockedDirectoryLink, supersedeDirectoryChanges } from "./HeldDirectoryChanges.adapter.ts"
import type { StoredMember } from "./internal/authRead.ts"
import { AuthModels, findAuthRow } from "./internal/authRead.ts"
import { readRefused } from "./internal/storage.ts"

/**
 * The app-owned SCIM table for operator-approved links, desired roles and the last revisions captured for
 * review. {@link Link} describes a row and {@link directoryRecords} exposes the table to the plugin outside
 * Better Auth's core schema.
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
 * Makes the app-owned {@link directoryLink} record available to the plugin's database callback in its active
 * transaction.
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

/**
 * One PostgreSQL row of {@link directoryLink} with the bound account, requested role and revisions seen.
 *
 * @category models
 */
export type Link = typeof directoryLink.$inferSelect
const notBound = () => new APIError("FORBIDDEN", { message: "Directory identity has no approved organization binding" })

/**
 * The role a directory user's state requests. A missing or inactive assignment is held closed. Only the
 * `inventory-viewers` group mapped by {@link linkedDirectory} requests the viewer role.
 */
const requestedRole = (input: SCIMProjectedUserState) =>
  input.active && A.some(input.grants, (grant) => grant.role === "viewer") ? "viewer" : null

/**
 * Only a directory subject bound by an operator in {@link directoryLink} may link an existing account. Its
 * email is never a lookup key.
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
 * Configures SCIM with the identity and projection rules from {@link linkedDirectory} and
 * {@link trialDirectoryConnection} instead of managed-connection tables.
 * {@link directoryRecords} exposes the app's {@link directoryLink} record. SCIM needs native transactions, so
 * the {@link PluginStores} selection limits it to PostgreSQL.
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
 * The {@link HeldDirectoryChange} a directory link's new revision asks of today's member, if any: a return,
 * a removal or the viewer role.
 */
const directoryChangeOf = Effect.fnUntraced(function* ({
  row,
  current,
  common
}: {
  readonly row: Link
  readonly current: O.Option<StoredMember>
  readonly common: Omit<Parameters<typeof HeldDirectoryChange.cases.Deactivation.make>[0], "kind">
}): Effect.fn.Return<O.Option<HeldDirectoryChange>, never, SecureRandom.SecureRandom> {
  if (O.isSome(current)) return heldForMember({ row, member: current.value, common })
  if (!row.active) return O.none()
  const random = yield* SecureRandom.SecureRandom
  const reserved = yield* random.uuidV4()
  const newMemberId = MemberId.make(reserved)
  const role = O.fromNullishOr(row.desiredRole).pipe(O.filter((wanted): wanted is "viewer" => wanted === "viewer"))
  return O.some(HeldDirectoryChange.cases.Reactivation.make({ ...common, newMemberId, role }))
})

/** For a current member: the directory removes them, gives them the viewer role, or asks nothing. */
const heldForMember = ({
  row,
  member,
  common
}: {
  readonly row: Link
  readonly member: StoredMember
  readonly common: Omit<Parameters<typeof HeldDirectoryChange.cases.Deactivation.make>[0], "kind">
}): O.Option<HeldDirectoryChange> => {
  if (!row.active) return O.some(HeldDirectoryChange.cases.Deactivation.make(common))
  const asksViewer = row.desiredRole === "viewer" && member.role !== "viewer"
  return asksViewer ? O.some(HeldDirectoryChange.cases.ViewerGrant.make({ ...common, role: "viewer" })) : O.none()
}

/**
 * Locks the binding with {@link lockedDirectoryLink} before comparing the assertion with the roster to prepare
 * a {@link HeldDirectoryChange} for review. Only the linked account's current membership can be removed or
 * changed. A reactivation reserves a new ID for the same account.
 *
 * @category programs
 */
export const captureDirectoryIntent = Effect.fn("Access.captureDirectoryIntent")(function* (input: {
  readonly pool: Pool
  readonly bindingId: string
  readonly organizationId: OrganizationId
}): Effect.fn.Return<void, StorageUnavailable, BetterAuth | SecureRandom.SecureRandom> {
  const { adapter } = yield* BetterAuth
  yield* lockedDirectoryLink({
    ...input,
    use: Effect.fnUntraced(function* ({
      client,
      link: row
    }: LockedLink): Effect.fn.Return<void, StorageUnavailable, SecureRandom.SecureRandom> {
      if (row.applied === row.revision) return
      const current = yield* findAuthRow({
        adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: row.organizationId },
          { field: "userId", value: row.userId },
          { field: "removedAt", value: null }
        ]
      }).pipe(readRefused("Directory.currentMember"))
      const account = yield* findAuthRow({
        adapter,
        spec: AuthModels.user,
        where: [{ field: "id", value: row.userId }]
      }).pipe(readRefused("Directory.boundAccount"))
      if (O.isNone(account)) return yield* StorageUnavailable.make({ during: "Read" })
      const common = {
        key: HeldDirectoryKey.make({ linkId: row.id, revision: row.revision }),
        organizationId: input.organizationId,
        // The membership the directory acts on now, or the one the link last named when nobody holds it.
        memberId: MemberId.make(current.pipe(O.match({ onNone: () => row.memberId, onSome: (member) => member.id }))),
        userId: UserId.make(row.userId),
        // The account's name, as the People page names a member whose account is linked.
        name: account.value.name,
        arrivedAt: yield* DateTime.now
      }
      const change = yield* directoryChangeOf({ row, current, common })
      yield* O.match(change, {
        onSome: (held) => holdDirectoryChange({ client, change: held }),
        onNone: () => supersedeDirectoryChanges({ client, organizationId: input.organizationId, key: common.key })
      })
      yield* Effect.tryPromise({
        try: () =>
          client.query('UPDATE "directoryLink" SET applied=revision WHERE "organizationId"=$1 AND id=$2', [
            input.organizationId,
            row.id
          ]),
        catch: () => StorageUnavailable.make({ during: "Write" })
      })
    })
  })
})
