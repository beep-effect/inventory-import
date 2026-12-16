/**
 * PostgreSQL review records beside the directory links that produced them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type * as Query from "@alchemy.run/domain/Query"
import { boolean, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core"
import type { Pool, PoolClient } from "pg"

import { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import type { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { HeldDirectoryChange } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import type { HeldDirectoryChangesShape } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import { HeldDirectoryChanges } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { requireRole } from "@inventory/kernel/Actor"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Sentence } from "@inventory/kernel/Text"

import type { Link } from "./DirectoryHandoff.adapter.ts"

/** Review records share the directory link's PostgreSQL transaction.
 *
 * @category models
 */
export const heldDirectoryChange = pgTable(
  "heldDirectoryChange",
  {
    organizationId: text("organizationId").notNull(),
    linkId: text("linkId").notNull(),
    revision: integer("revision").notNull(),
    payload: text("payload").notNull(),
    settled: boolean("settled").notNull().default(false)
  },
  (row) => [primaryKey({ name: "heldDirectoryChange_pkey", columns: [row.organizationId, row.linkId, row.revision] })]
)

const readFailed = () => StorageUnavailable.make({ during: "Read" })
const writeFailed = () => StorageUnavailable.make({ during: "Write" })
const storedChange = S.fromJsonString(HeldDirectoryChange)
const badPayload = () => Invariant.make({ message: "A held directory change failed its schema." })
const decodeChange = (payload: string) =>
  S.decodeEffect(storedChange)(payload).pipe(Effect.catch(() => Effect.die(badPayload())))

/** Serialize directory capture and admin decisions on the same organization link.
 *
 * @category programs
 */
export const lockedDirectoryLink = <A, E, R>(
  input: { readonly pool: Pool; readonly organizationId: OrganizationId; readonly bindingId: string },
  use: (client: PoolClient, row: Link) => Effect.Effect<A, E, R>
): Effect.Effect<O.Option<A>, E | StorageUnavailable, R> =>
  Effect.scoped(
    Effect.acquireRelease(Effect.tryPromise({ try: () => input.pool.connect(), catch: readFailed }), (client) =>
      Effect.sync(() => client.release())
    ).pipe(
      Effect.flatMap((client) =>
        Effect.acquireUseRelease(
          Effect.tryPromise({ try: () => client.query("BEGIN"), catch: writeFailed }),
          () =>
            Effect.gen(function* () {
              const found = yield* Effect.tryPromise({
                try: () =>
                  client.query<Link>('SELECT * FROM "directoryLink" WHERE "organizationId"=$1 AND id=$2 FOR UPDATE', [
                    input.organizationId,
                    input.bindingId
                  ]),
                catch: readFailed
              })
              const row = A.head(found.rows)
              const result = yield* Effect.transposeOption(O.map(row, (link) => use(client, link)))
              yield* Effect.tryPromise({ try: () => client.query("COMMIT"), catch: writeFailed })
              return result
            }),
          (_, exit) =>
            Exit.isSuccess(exit) ? Effect.void : Effect.promise(() => client.query("ROLLBACK")).pipe(Effect.asVoid)
        )
      )
    )
  )

/** Capture a revision once, including across retries of the SCIM response.
 *
 * @category programs
 */
export const holdDirectoryChange = (client: Pool | PoolClient, change: HeldDirectoryChange) =>
  S.encodeEffect(storedChange)(change).pipe(
    Effect.catch(() => Effect.die(badPayload())),
    Effect.flatMap((payload) =>
      Effect.tryPromise({
        try: () =>
          client.query(
            `INSERT INTO "heldDirectoryChange" ("organizationId","linkId",revision,payload)
              VALUES ($1,$2,$3,$4) ON CONFLICT ("organizationId","linkId",revision) DO NOTHING`,
            [change.organizationId, change.key.linkId, change.key.revision, payload]
          ),
        catch: writeFailed
      })
    ),
    Effect.asVoid
  )

const refused = (reason: string) => DirectoryChangeRefused.make({ reason: Sentence.make(reason) })

const send = Effect.fn("HeldDirectoryChanges.send")(function* (
  change: HeldDirectoryChange,
  actor: Member
): Effect.fn.Return<Query.AtLeastInput, DirectoryChangeRefused | StorageUnavailable, MemberCommands> {
  const model = yield* MemberCommands
  if (!(yield* model.founded(actor.organizationId))) {
    return yield* refused("This organization's People records are not ready for directory changes.")
  }
  const commandId = `directory/${change.key.linkId}/${change.key.revision}`
  const actorInput = { organizationId: actor.organizationId, by: actor.id }
  const act = HeldDirectoryChange.match(change, {
    Deactivation: ({ memberId, userId }) =>
      model.remove(RemoveMember.Command.make({ ...actorInput, memberId, userId }), commandId),
    Reactivation: ({ newMemberId, userId, role }) =>
      Effect.fromOption(role).pipe(
        Effect.mapError(() => refused("The directory has not granted a role for this person.")),
        Effect.flatMap((granted) =>
          model.add(AddMember.Command.make({ ...actorInput, memberId: newMemberId, userId, role: granted }), commandId)
        )
      ),
    ViewerGrant: ({ memberId, role }) =>
      model.changeRole(ChangeRole.Command.make({ ...actorInput, memberId, role }), commandId)
  })
  return yield* act.pipe(
    Effect.mapError((failure) => {
      if (StorageUnavailable.is(failure) || DirectoryChangeRefused.is(failure)) return failure
      return refused("The membership could not be changed. Review the person’s current access and try again.")
    })
  )
})

const settle = (client: PoolClient, organizationId: OrganizationId, key: HeldDirectoryKey) =>
  Effect.tryPromise({
    try: () =>
      client.query(
        'UPDATE "heldDirectoryChange" SET settled=true WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3',
        [organizationId, key.linkId, key.revision]
      ),
    catch: writeFailed
  }).pipe(Effect.asVoid)

/** Hold and review directory assertions in the trial PostgreSQL database.
 *
 * @category layers
 */
export const heldDirectoryChanges = (connection: Effect.Effect<Pool, never, Scope.Scope>) =>
  Layer.succeed(
    HeldDirectoryChanges,
    HeldDirectoryChanges.of({
      hold: (change) => Effect.scoped(Effect.flatMap(connection, (pool) => holdDirectoryChange(pool, change))),
      list: () =>
        Effect.scoped(
          Effect.gen(function* () {
            const actor = yield* requireRole("admin")
            const pool = yield* connection
            const rows = yield* Effect.tryPromise({
              try: () =>
                pool.query<{ readonly payload: string }>(
                  'SELECT payload FROM "heldDirectoryChange" WHERE "organizationId"=$1 AND NOT settled ORDER BY "linkId",revision',
                  [actor.organizationId]
                ),
              catch: readFailed
            })
            return yield* Effect.forEach(rows.rows, ({ payload }) => decodeChange(payload))
          })
        ),
      confirm: (key) =>
        Effect.scoped(
          Effect.gen(function* () {
            const actor = yield* requireRole("admin")
            const pool = yield* connection
            const receipt = yield* lockedDirectoryLink(
              { pool, organizationId: actor.organizationId, bindingId: key.linkId },
              (client, link) =>
                Effect.gen(function* () {
                  const found = yield* Effect.tryPromise({
                    try: () =>
                      client.query<{ readonly payload: string }>(
                        'SELECT payload FROM "heldDirectoryChange" WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3 AND NOT settled',
                        [actor.organizationId, key.linkId, key.revision]
                      ),
                    catch: readFailed
                  })
                  const row = A.head(found.rows)
                  if (O.isNone(row)) return O.none()
                  if (link.revision !== key.revision) {
                    return yield* refused(
                      "The directory has changed this person's access request since this change arrived."
                    )
                  }
                  const change = yield* decodeChange(row.value.payload)
                  const commits = yield* send(change, actor)
                  yield* settle(client, actor.organizationId, key)
                  return O.some(commits)
                })
            )
            // Wait outside the link lock so other reviews can proceed. A committed command still settles if the
            // roster read is behind or the admin removed their own membership.
            const model = yield* MemberCommands
            yield* O.match(O.flatten(receipt), {
              onNone: () => Effect.void,
              onSome: (commits) => model.people(commits).pipe(Effect.asVoid, Effect.ignore)
            })
          })
        ),
      dismiss: (key) =>
        Effect.scoped(
          Effect.gen(function* () {
            const actor = yield* requireRole("admin")
            const pool = yield* connection
            yield* lockedDirectoryLink(
              { pool, organizationId: actor.organizationId, bindingId: key.linkId },
              (client) => settle(client, actor.organizationId, key)
            )
          })
        )
    } satisfies HeldDirectoryChangesShape)
  )
