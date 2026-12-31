/**
 * Revoke the departing scopes before touching their files. A blocked deletion stays in the index until a retry.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as Hex from "effect/encoding/Hex"

import { fileDatabase } from "@beep/browser/Storage"
import { browserLocks } from "@beep/browser/Window"

import type { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { Enrollment } from "@inventory/catalog-local/Draft"
import { holdLock } from "@inventory/client/Locks.browser"
import { Member } from "@inventory/kernel/Member"
import { eraseSignedOutFile } from "@inventory/review/SavedProgress/SavedFile.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { selected } from "./Access.rules.ts"
import type { IndexChange } from "./Index.browser.ts"
import { readIndex, withIndex } from "./Index.browser.ts"
import { OfflineIndex } from "./values/OfflineIndex.value.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

const cleanup = OfflineRefusal.because("Cleanup")

/**
 * The Blob and the private SQL draft use the same private file id.
 *
 * @category getters
 */
export const fileScope = ({ row, file }: { readonly row: Prepared; readonly file: string }): ProgressScope => ({
  organizationId: row.enrollment.scope,
  memberId: row.account,
  screen: file
})

const eraseDatabase = (name: string) =>
  Effect.callback<void, OfflineRefusal>((resume) => {
    const request = O.flatMap(fileDatabase(), (db) => O.liftThrowable(() => db.deleteDatabase(name))())
    const refuse = () => resume(Effect.fail(cleanup()))
    if (O.isNone(request)) return refuse()
    // A retiring worker can still have an IndexedDB handle when its Web Lock is released.
    // The browser continues a blocked delete once the handle closes. Let the outer deadline
    // bound that wait, keeping the cleanup marker until onsuccess.
    request.value.onerror = refuse
    request.value.onsuccess = () => resume(Effect.void)
    return Effect.sync(() => {
      request.value.onerror = null
      request.value.onsuccess = null
    })
  })

// Keep the database lock until both stores and the tombstone agree. A later retry cannot erase a fresh enrollment.
const erase = Effect.fn("Offline.erase")(
  function* (row: Prepared): Effect.fn.Return<void, OfflineRefusal, Scope.Scope> {
    const { scope, grant } = row.enrollment
    const locks = browserLocks()
    if (O.isNone(locks)) return yield* cleanup()
    const held = yield* holdLock({
      locks: locks.value,
      name: "idb://private-csv-" + scope,
      options: { mode: "exclusive" }
    }).pipe(Effect.mapError(cleanup))
    if (!held) return yield* cleanup()
    // Database deletion can block. Only the per-scope lock may span this wait.
    const marked = (entry: Prepared) => entry.enrollment.grant === grant && entry.clearing
    const found = A.findFirst((yield* readIndex).entries, marked)
    if (O.isNone(found)) return
    if (O.isSome(found.value.file)) {
      yield* eraseSignedOutFile(fileScope({ row: found.value, file: found.value.file.value })).pipe(
        Effect.mapError(cleanup)
      )
    }
    yield* eraseDatabase("/pglite/private-csv-" + scope)
    yield* eraseDatabase(Enrollment.reserve(scope))
    yield* withIndex(
      Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
        if (!A.some(index.entries, marked)) return
        yield* put(
          OfflineIndex.make({
            active: O.filter(index.active, (key) => key !== grant),
            entries: A.filter(index.entries, (other) => other.enrollment.grant !== grant)
          })
        )
      })
    )
  },
  Effect.scoped,
  Effect.timeout("4 seconds"),
  Effect.mapError(cleanup)
)

const resume = Effect.fn("Offline.cleanup")(function* (
  rows: ReadonlyArray<Prepared>
): Effect.fn.Return<void, OfflineRefusal> {
  const outcomes = yield* Effect.forEach(rows, (row) => erase(row).pipe(Effect.result), { concurrency: 1 })
  for (const result of outcomes) yield* Effect.fromResult(result)
})

/**
 * Retry interrupted purges, without touching a different account that is ready to open.
 *
 * @category programs
 */
export const resumeCleanup = Effect.fn("Offline.resumeCleanup")(function* (
  target: O.Option<string>
): Effect.fn.Return<void, OfflineRefusal> {
  const index = yield* readIndex
  const scope = O.orElse(target, () => O.map(selected(index), (row) => row.enrollment.scope))
  const pending = A.filter(index.entries, (row) => row.clearing)
  const [own, others] = A.partition(
    pending,
    Filter.fromPredicate((row: Prepared) => O.isNone(scope) || O.contains(scope, row.enrollment.scope))
  )
  if (A.isReadonlyArrayNonEmpty(others)) yield* resume(others).pipe(Effect.result, Effect.forkDetach)
  yield* resume(own)
})

const mark = (matches: (row: Prepared) => Effect.Effect<boolean, OfflineRefusal>) =>
  withIndex(
    Effect.fnUntraced(function* ({
      index,
      put
    }: IndexChange): Effect.fn.Return<ReadonlyArray<Prepared>, OfflineRefusal> {
      const targets = yield* Effect.filter(index.entries, matches)
      if (A.isReadonlyArrayEmpty(targets)) return targets
      const entries = A.map(index.entries, (row) =>
        A.contains(targets, row) ? Prepared.make(Struct.assign(row, { clearing: true, locked: true })) : row
      )
      yield* put(OfflineIndex.make({ active: index.active, entries }))
      return targets
    })
  )

/**
 * Only the exact grant the operator disabled or the server revoked may be removed.
 *
 * @category programs
 */
export const disable = (enrollment: Enrollment) =>
  mark((row) =>
    Effect.succeed(row.enrollment.grant === enrollment.grant && row.enrollment.scope === enrollment.scope)
  ).pipe(Effect.flatMap(resume))

/**
 * Locate this account even when its last prepared membership is missing from the menu.
 * The account-specific digest is for cleanup only and never authorizes a read.
 *
 * @category programs
 */
export const cleanupOwner = Effect.fn("Offline.cleanupOwner")(function* ({
  email,
  account
}: {
  readonly email: O.Option<AccountEmail>
  readonly account: string
}): Effect.fn.Return<string, OfflineRefusal> {
  if (O.isNone(email)) return yield* cleanup()
  const bytes = new TextEncoder().encode(account + "\n" + Redacted.value(email.value))
  const hash = yield* Effect.tryPromise({ try: () => crypto.subtle.digest("SHA-256", bytes), catch: cleanup })
  return Hex.encode(new Uint8Array(hash))
})

/**
 * The account whose prepared memberships are looked for: its address, and every membership its session lists.
 *
 * @category models
 */
export type Departing = {
  readonly actor: O.Option<Member>
  readonly email: O.Option<AccountEmail>
  readonly organizations: ReadonlyArray<OrganizationChoice>
}

const membershipsOf = ({ actor, organizations }: Departing): ReadonlyArray<string> =>
  A.appendAll(
    A.map(A.fromOption(actor), Member.key),
    A.getSomes(
      A.map(organizations, ({ id, memberId }) =>
        O.map(memberId, (member) => Member.key({ id: member, organizationId: id }))
      )
    )
  )

// The digest finds a membership the account has lost. The membership finds a row prepared under an earlier address.
const ownedBy = (session: Departing) => {
  const memberships = membershipsOf(session)
  return (entry: Prepared) =>
    cleanupOwner({ email: session.email, account: entry.account }).pipe(
      Effect.map((owner) => owner === entry.cleanupOwner || A.contains(memberships, entry.member))
    )
}

// Once the import was removed online, the copy here is the only one, although the server had the file before.
const isOnlyHere = (row: Prepared) =>
  O.isSome(row.file) && (!Eq.equals(row.file, row.sharedFile) || O.exists(row.handover, ({ removed }) => removed))

/**
 * What signing out would lose: the files and choices that only this browser is known to have. It includes switched-away
 * memberships, found through the signed account handle.
 *
 * @category programs
 */
export const privateProgress = (session: Departing) =>
  readIndex.pipe(
    Effect.flatMap((index) => Effect.filter(index.entries, ownedBy(session))),
    Effect.map((rows) => ({
      files: A.countBy(rows, isOnlyHere),
      decisions: A.reduce(rows, 0, (count, row) => count + row.pending)
    }))
  )

/**
 * The departing account's files, locked and marked for removal.
 *
 * @category models
 */
export interface PrivateFence {
  /** Erases what was marked, and tells whether all of it went. */
  readonly erase: Effect.Effect<boolean>
  /** Takes back this attempt's marks, for a sign-out that did not happen. The files stay locked until an online check. */
  readonly release: Effect.Effect<void>
}

// A row that was marked before this attempt stays marked: something else asked for its removal.
const release = (rows: ReadonlyArray<Prepared>) => {
  const grants = A.map(
    A.filter(rows, (row) => !row.clearing),
    (row) => row.enrollment.grant
  )
  const marked = (row: Prepared) => row.clearing && A.contains(grants, row.enrollment.grant)
  return withIndex(({ index, put }) =>
    A.some(index.entries, marked)
      ? put(
          OfflineIndex.make({
            active: index.active,
            entries: A.map(index.entries, (row) =>
              marked(row) ? Prepared.make(Struct.assign(row, { clearing: false })) : row
            )
          })
        )
      : Effect.void
  ).pipe(Effect.ignore({ log: "Warn", message: "The browser kept offline files marked for removal" }))
}

/**
 * Fence all of the departing account's prepared memberships in one write before removing any.
 *
 * @category programs
 */
export const fencePrivate = (session: Departing): Effect.Effect<PrivateFence, OfflineRefusal> =>
  mark(ownedBy(session)).pipe(Effect.map((rows) => ({ erase: Effect.isSuccess(resume(rows)), release: release(rows) })))

/**
 * Erases what an earlier sign-out marked and could not finish.
 *
 * **Details**
 *
 * The rows of the signed-in account stay, for its own sign-out may be under way in another tab, or have just been
 * refused.
 *
 * @category programs
 */
export const finishCleanup = Effect.fn("Offline.finishCleanup")(function* (
  session: SessionView
): Effect.fn.Return<void, OfflineRefusal> {
  const index = yield* readIndex
  const pending = A.filter(index.entries, (row) => row.clearing)
  if (SessionView.guards.SignedOut(session)) return yield* resume(pending)
  const isOwn = ownedBy(session)
  const left = yield* Effect.filter(pending, (row) => Effect.map(isOwn(row), (own) => !own))
  yield* resume(left)
})
