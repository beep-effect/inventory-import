/**
 * {@link heldDirectoryChanges} implements {@link HeldDirectoryChanges} by storing PostgreSQL review records beside the
 * directory links that produced them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import { integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core"
import type { Pool, PoolClient } from "pg"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import type { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { HeldDirectoryChange } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import type { HeldDirectoryChangesShape } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import { HeldDirectoryChanges } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import type { MemberCommandsShape } from "@inventory/access-domain/People/MemberCommands.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import * as PeopleHandlers from "@inventory/access-domain/People/People.handler"
import { peopleFounded } from "@inventory/access-domain/People/PeopleFounding.rules"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { requireRole } from "@inventory/kernel/Actor"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Sentence } from "@inventory/kernel/Text"

import type { Link } from "./DirectoryHandoff.adapter.ts"
import { $I } from "./internal/identity.ts"

/**
 * The model's read position after a committed command, as the `people` read of {@link MemberCommandsShape} takes it.
 */
type AtLeast = Parameters<MemberCommandsShape["people"]>[0]

const HeldDirectoryState = LiteralKit(["Held", "Confirmed", "Dismissed", "Superseded"]).pipe(
  $I.annotate("HeldDirectoryState", { description: "The review state of a stored directory revision" })
)
type HeldDirectoryState = typeof HeldDirectoryState.Type

/**
 * Each {@link HeldDirectoryChange} is stored in the PostgreSQL transaction that {@link lockedDirectoryLink} opens for
 * its {@link Link}.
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
    state: text("state", { enum: HeldDirectoryState.literals }).notNull().default(HeldDirectoryState.Enum.Held),
    /** The admin whose confirmation began, committed before the change is applied so a retry sends the same command. */
    confirmingBy: text("confirmingBy")
  },
  (row) => [primaryKey({ name: "heldDirectoryChange_pkey", columns: [row.organizationId, row.linkId, row.revision] })]
)

const readFailed = () => StorageUnavailable.make({ during: "Read" })
const writeFailed = () => StorageUnavailable.make({ during: "Write" })
const storedChange = S.fromJsonString(HeldDirectoryChange).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const badPayload = () => Invariant.make({ message: "A held directory change failed its schema." })
const decodeChange = (payload: string) =>
  storedChange.decodeEffect(payload).pipe(Effect.catch(() => Effect.die(badPayload())))

/** A directory {@link Link} locked by {@link lockedDirectoryLink}, with the connection that holds it.
 *
 * @category models
 */
export interface LockedLink {
  readonly client: PoolClient
  readonly link: Link
}

/**
 * Serialize capture by {@link holdDirectoryChange} and admin decisions in {@link heldDirectoryChanges} on the same
 * organization link. The callback receives a {@link LockedLink}.
 *
 * @category programs
 */
export const lockedDirectoryLink = <A, E, R>(input: {
  readonly pool: Pool
  readonly organizationId: OrganizationId
  readonly bindingId: string
  readonly use: (locked: LockedLink) => Effect.Effect<A, E, R>
}): Effect.Effect<O.Option<A>, E | StorageUnavailable, R> =>
  Effect.scoped(
    Effect.acquireRelease(Effect.tryPromise({ try: () => input.pool.connect(), catch: readFailed }), (client) =>
      Effect.sync(() => client.release())
    ).pipe(
      Effect.flatMap((client) =>
        Effect.acquireUseRelease(
          Effect.tryPromise({ try: () => client.query("BEGIN"), catch: writeFailed }),
          Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<A>, E | StorageUnavailable, R> {
            const found = yield* Effect.tryPromise({
              try: () =>
                client.query<Link>('SELECT * FROM "directoryLink" WHERE "organizationId"=$1 AND id=$2 FOR UPDATE', [
                  input.organizationId,
                  input.bindingId
                ]),
              catch: readFailed
            })
            const result = yield* A.head(found.rows).pipe(
              O.map((link) => input.use({ client, link })),
              Effect.transposeOption
            )
            yield* Effect.tryPromise({ try: () => client.query("COMMIT"), catch: writeFailed })
            return result
          }),
          (_, exit) =>
            Exit.isSuccess(exit) ? Effect.void : Effect.promise(() => client.query("ROLLBACK")).pipe(Effect.asVoid)
        )
      )
    )
  )

/** Move one link's held reviews to a state: those older than a key's revision, or the key's own. */
const moveHeld = ({
  client,
  organizationId,
  key,
  state,
  older
}: {
  readonly client: PoolClient
  readonly organizationId: OrganizationId
  readonly key: HeldDirectoryKey
  readonly state: HeldDirectoryState
  /** Whether to move the revisions older than the key's, not the key's own. */
  readonly older: boolean
}) =>
  Effect.tryPromise({
    try: () =>
      client.query(
        `UPDATE "heldDirectoryChange" SET state=$4 WHERE "organizationId"=$1 AND "linkId"=$2 AND revision${older ? "<" : "="}$3 AND state=$5`,
        [organizationId, key.linkId, key.revision, state, HeldDirectoryState.Enum.Held]
      ),
    catch: writeFailed
  }).pipe(Effect.asVoid)

/**
 * Close older reviews when the directory supersedes their assertion, under the lock acquired by
 * {@link lockedDirectoryLink}.
 *
 * @category programs
 */
export const supersedeDirectoryChanges = (input: {
  readonly client: PoolClient
  readonly organizationId: OrganizationId
  readonly key: HeldDirectoryKey
}) => moveHeld({ ...input, state: HeldDirectoryState.Enum.Superseded, older: true })

/**
 * Capture a revision once under the lock from {@link lockedDirectoryLink}, including across retries of the SCIM
 * response. Close older reviews with {@link supersedeDirectoryChanges}.
 *
 * @category programs
 */
export const holdDirectoryChange = ({
  client,
  change
}: {
  readonly client: PoolClient
  readonly change: HeldDirectoryChange
}) =>
  storedChange.encodeEffect(change).pipe(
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
    Effect.andThen(supersedeDirectoryChanges({ client, organizationId: change.organizationId, key: change.key }))
  )

const refused = (reason: string) => DirectoryChangeRefused.make({ reason: Sentence.make(reason) })

const grantRequired = () => refused("The directory has not granted a role for this person.")

const send = Effect.fn("HeldDirectoryChanges.send")(function* ({
  change,
  actor,
  by,
  model
}: {
  readonly change: HeldDirectoryChange
  readonly actor: Member
  readonly by: MemberId
  readonly model: MemberCommandsShape
}): Effect.fn.Return<AtLeast, DirectoryChangeRefused | StorageUnavailable> {
  const commandId = `directory/${change.key.linkId}/${change.key.revision}`
  // The admin who began the confirmation, not whoever retries it: the model answers a reused id only for the same input.
  const actorInput = { organizationId: actor.organizationId, by }
  const act = HeldDirectoryChange.match(change, {
    Deactivation: ({ memberId, userId }) =>
      model.remove({ command: RemoveMember.Command.make({ ...actorInput, memberId, userId }), commandId }),
    Reactivation: ({ newMemberId, userId, role }) =>
      Effect.fromOption(role).pipe(
        Effect.mapError(grantRequired),
        Effect.flatMap((granted) =>
          model.add({
            command: AddMember.Command.make({ ...actorInput, memberId: newMemberId, userId, role: granted }),
            commandId
          })
        )
      ),
    ViewerGrant: ({ memberId, role }) =>
      model.changeRole({ command: ChangeRole.Command.make({ ...actorInput, memberId, role }), commandId })
  })
  return yield* act.pipe(
    Effect.mapError((failure) => {
      if (StorageUnavailable.is(failure) || DirectoryChangeRefused.is(failure)) return failure
      return refused("The membership could not be changed. Review the person’s current access and try again.")
    })
  )
})

const writeStored = (change: HeldDirectoryChange) =>
  HeldDirectoryChange.match(change, {
    Deactivation: ({ memberId }) =>
      // The stored removal may have committed before the review transaction could record confirmation.
      // A missing membership with this ID already satisfies the removal.
      PeopleHandlers.removeStoredPerson(memberId).pipe(Effect.catchTag("PersonNotFound", () => Effect.void)),
    Reactivation: ({ userId, name, role }) =>
      Effect.fromOption(role).pipe(
        Effect.mapError(grantRequired),
        Effect.flatMap((granted) =>
          PeopleHandlers.addStoredAccount({ account: Account.make({ userId, name }), role: granted })
        ),
        Effect.flatMap((outcome) =>
          Result.isFailure(outcome) ? Effect.fail(refused(outcome.failure.todo)) : Effect.void
        )
      ),
    ViewerGrant: ({ memberId, role }) => PeopleHandlers.changeStoredRole({ member: memberId, role }).pipe(Effect.asVoid)
  }).pipe(
    Effect.catchTags({
      LastAdmin: (error) => Effect.fail(refused(error.reason)),
      PersonNotFound: (error) => Effect.fail(refused(error.reason))
    })
  )

const apply = Effect.fn("HeldDirectoryChanges.apply")(function* (input: {
  readonly change: HeldDirectoryChange
  readonly actor: Member
  readonly by: MemberId
}): Effect.fn.Return<
  O.Option<AtLeast>,
  DirectoryChangeRefused | Forbidden | StorageUnavailable,
  CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
> {
  const model = yield* MemberCommands
  const store = yield* PeopleStore
  if (yield* peopleFounded({ store, commands: model })(input.actor.organizationId)) {
    return yield* send({ ...input, model }).pipe(Effect.asSome)
  }
  yield* writeStored(input.change)
  return O.none()
})

const replaced = () => refused("A newer directory change replaced this one.")

/** A {@link HeldDirectoryChange} stored as JSON text and the admin who began confirming it, if any. */
interface Pending {
  readonly payload: string
  readonly confirmingBy: O.Option<MemberId>
}

const pending = Effect.fn("HeldDirectoryChanges.pending")(function* ({
  client,
  link,
  organizationId,
  key
}: {
  readonly client: PoolClient
  readonly link: Link
  readonly organizationId: OrganizationId
  readonly key: HeldDirectoryKey
}): Effect.fn.Return<O.Option<Pending>, DirectoryChangeRefused | StorageUnavailable> {
  const found = yield* Effect.tryPromise({
    try: () =>
      client.query<{
        readonly payload: string
        readonly state: HeldDirectoryState
        readonly confirmingBy: string | null
      }>(
        'SELECT payload, state, "confirmingBy" FROM "heldDirectoryChange" WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3',
        [organizationId, key.linkId, key.revision]
      ),
    catch: readFailed
  })
  const row = A.head(found.rows)
  if (O.isNone(row)) return O.none()
  if (row.value.state === HeldDirectoryState.Enum.Superseded) return yield* replaced()
  if (row.value.state !== HeldDirectoryState.Enum.Held) return O.none()
  if (link.revision !== key.revision) return yield* replaced()
  return O.some({
    payload: row.value.payload,
    confirmingBy: O.fromNullishOr(row.value.confirmingBy).pipe(O.map(MemberId.make))
  })
})

/** A held change an admin acts on: who acts, the change as stored, and the locked link and key it is under. */
interface HeldReview extends Pending {
  readonly actor: Member
  readonly scope: {
    readonly client: PoolClient
    readonly link: Link
    readonly organizationId: OrganizationId
    readonly key: HeldDirectoryKey
  }
}

/**
 * Look up the change for admin review under the lock from {@link lockedDirectoryLink}. Return none if it is no longer
 * held.
 */
const reviewHeld = Effect.fn("HeldDirectoryChanges.review")(function* <A, E, R>(input: {
  readonly connection: Effect.Effect<Pool, never, Scope.Scope>
  readonly key: HeldDirectoryKey
  readonly act: (held: HeldReview) => Effect.Effect<A, E, R>
}): Effect.fn.Return<
  O.Option<O.Option<A>>,
  E | Forbidden | DirectoryChangeRefused | StorageUnavailable,
  R | CurrentActor | Scope.Scope
> {
  const actor = yield* requireRole("admin")
  const pool = yield* input.connection
  const underLock = Effect.fnUntraced(function* ({
    client,
    link
  }: LockedLink): Effect.fn.Return<O.Option<A>, E | DirectoryChangeRefused | StorageUnavailable, R> {
    const scope = { client, link, organizationId: actor.organizationId, key: input.key }
    const held = yield* pending(scope)
    if (O.isNone(held)) return O.none<A>()
    const done = yield* input.act({ ...held.value, actor, scope })
    return O.some(done)
  })
  return yield* lockedDirectoryLink({
    pool,
    organizationId: actor.organizationId,
    bindingId: input.key.linkId,
    use: underLock
  })
})

/** A confirmation applied, with the model's commits when it holds the organization, or the refusal it met. */
type Confirmation = Result.Result<O.Option<AtLeast>, DirectoryChangeRefused>

/** Set or clear who began confirming one held change, under its link's lock. */
const confirming = ({ scope, by }: { readonly scope: HeldReview["scope"]; readonly by: O.Option<MemberId> }) => {
  const held = [scope.organizationId, scope.key.linkId, scope.key.revision, HeldDirectoryState.Enum.Held]
  const statement = O.match(by, {
    onNone: () => ({
      text: 'UPDATE "heldDirectoryChange" SET "confirmingBy"=NULL WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3 AND state=$4',
      values: held
    }),
    onSome: (member) => ({
      text: 'UPDATE "heldDirectoryChange" SET "confirmingBy"=$5 WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3 AND state=$4',
      values: [...held, member]
    })
  })
  return Effect.tryPromise({ try: () => scope.client.query(statement), catch: writeFailed }).pipe(Effect.asVoid)
}

/** Record the acting admin as the one confirming, in its own transaction, unless a confirmation already began. */
const beginConfirming = ({ actor, confirmingBy, scope }: HeldReview) =>
  O.isSome(confirmingBy) ? Effect.void : confirming({ scope, by: O.some(actor.id) })

/**
 * Confirm one held change as the admin who began confirming it and mark it confirmed.
 * Return the model's commits when {@link peopleFounded} finds that the model holds the organization.
 * A refusal applied nothing, so it clears who was confirming and the change can be dismissed;
 * any other failure keeps it, since the change may have applied.
 */
const confirmHeld = Effect.fnUntraced(function* ({
  actor,
  payload,
  confirmingBy,
  scope
}: HeldReview): Effect.fn.Return<
  Confirmation,
  Forbidden | StorageUnavailable,
  CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
> {
  const change = yield* decodeChange(payload)
  // A retry keeps the admin who began, so the model is sent the same command under the same id. A mark a refusal
  // cleared since is set again here, and commits with the confirmation or not at all.
  const by = yield* O.match(confirmingBy, {
    onNone: () => confirming({ scope, by: O.some(actor.id) }).pipe(Effect.as(actor.id)),
    onSome: Effect.succeed
  })
  const applied = yield* apply({ change, actor, by }).pipe(
    Effect.map((commits): Confirmation => Result.succeed(commits)),
    Effect.catchTag("DirectoryChangeRefused", (refusal) =>
      confirming({ scope, by: O.none() }).pipe(Effect.as<Confirmation>(Result.fail(refusal)))
    )
  )
  if (Result.isSuccess(applied)) {
    yield* moveHeld({ ...scope, state: HeldDirectoryState.Enum.Confirmed, older: false })
  }
  return applied
})

const begunAlready = () =>
  refused("A confirmation of this change began and may have changed access. Confirm it again to finish.")

/** Dismiss one held change without changing membership; refused once a confirmation of it began. */
const dismissHeld = ({
  confirmingBy,
  scope
}: HeldReview): Effect.Effect<void, DirectoryChangeRefused | StorageUnavailable> =>
  O.isSome(confirmingBy)
    ? Effect.fail(begunAlready())
    : moveHeld({ ...scope, state: HeldDirectoryState.Enum.Dismissed, older: false })

/** What a confirmation settled: the model's commits to wait for, if any, or the refusal it met. */
const settled = (receipt: O.Option<O.Option<Confirmation>>): Effect.Effect<O.Option<AtLeast>, DirectoryChangeRefused> =>
  receipt.pipe(
    O.flatten,
    O.match({
      onNone: () => Effect.succeedNone,
      onSome: Effect.fromResult
    })
  )

/** Implement {@link HeldDirectoryChanges} to hold and review directory assertions in the trial PostgreSQL database.
 *
 * @category layers
 */
export const heldDirectoryChanges = (connection: Effect.Effect<Pool, never, Scope.Scope>) =>
  Layer.sync(HeldDirectoryChanges, () => {
    const hold: HeldDirectoryChangesShape["hold"] = (change) =>
      Effect.scoped(
        connection.pipe(
          Effect.flatMap((pool) =>
            lockedDirectoryLink({
              pool,
              organizationId: change.organizationId,
              bindingId: change.key.linkId,
              use: ({ client, link }) =>
                link.revision === change.key.revision ? holdDirectoryChange({ client, change }) : Effect.void
            })
          )
        )
      ).pipe(Effect.asVoid)
    const list: HeldDirectoryChangesShape["list"] = Effect.scoped(
      Effect.gen(function* () {
        // Only an admin reads held changes; anyone else reads none, so the list is never refused.
        const admin = yield* Effect.option(requireRole("admin"))
        if (O.isNone(admin)) return []
        const actor = admin.value
        const pool = yield* connection
        const rows = yield* Effect.tryPromise({
          try: () =>
            pool.query<{ readonly payload: string }>(
              'SELECT payload FROM "heldDirectoryChange" WHERE "organizationId"=$1 AND state=$2 ORDER BY "linkId",revision',
              [actor.organizationId, HeldDirectoryState.Enum.Held]
            ),
          catch: readFailed
        })
        return yield* Effect.forEach(rows.rows, ({ payload }) => decodeChange(payload), { concurrency: 1 })
      })
    )
    const confirm: HeldDirectoryChangesShape["confirm"] = (key) =>
      Effect.scoped(
        Effect.gen(function* () {
          // Who confirms is committed first, so a failure after the change applied leaves a retry that finishes it.
          yield* reviewHeld({ connection, key, act: beginConfirming })
          const receipt = yield* reviewHeld({ connection, key, act: confirmHeld })
          const commits = yield* settled(receipt)
          // Wait outside the link lock so other reviews can proceed. A committed command still settles if the
          // roster read is behind or the admin removed their own membership.
          const model = yield* MemberCommands
          yield* O.match(commits, {
            onNone: () => Effect.void,
            onSome: (commits) =>
              model
                .people(commits)
                .pipe(
                  Effect.asVoid,
                  Effect.ignore({ log: "Debug", message: "The roster read had not caught up after a confirm" })
                )
          })
        })
      )
    const dismiss: HeldDirectoryChangesShape["dismiss"] = (key) =>
      Effect.scoped(reviewHeld({ connection, key, act: dismissHeld })).pipe(Effect.asVoid)
    return HeldDirectoryChanges.of({ hold, list, confirm, dismiss })
  })
