/**
 * Revoke the departing scopes before touching their files. A blocked deletion stays in the index until a retry.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import { fileDatabase } from "@beep/browser/Storage"
import { browserLocks } from "@beep/browser/Window"

import type { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import type { Enrollment } from "@inventory/catalog-local/Draft"
import { holdLock } from "@inventory/client/Locks.browser"
import { Member } from "@inventory/kernel/Member"
import { eraseSignedOutFile } from "@inventory/review/SavedProgress/SavedFile.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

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

const eraseDatabase = (scope: string) =>
  Effect.callback<void, OfflineRefusal>((resume) => {
    const request = O.flatMap(fileDatabase(), (db) =>
      O.liftThrowable(() => db.deleteDatabase("/pglite/private-csv-" + scope))()
    )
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
    yield* withIndex(
      Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
        const found = A.findFirst(
          index.entries,
          (candidate) => candidate.enrollment.grant === grant && candidate.clearing
        )
        if (O.isNone(found)) return
        if (O.isSome(found.value.file)) {
          yield* eraseSignedOutFile(fileScope({ row: found.value, file: found.value.file.value })).pipe(
            Effect.mapError(cleanup)
          )
        }
        yield* eraseDatabase(scope)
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
export const resumeCleanup = readIndex.pipe(
  Effect.flatMap((index) => resume(A.filter(index.entries, (row) => row.clearing)))
)

const mark = (matches: (row: Prepared) => boolean) =>
  withIndex(
    Effect.fnUntraced(function* ({
      index,
      put
    }: IndexChange): Effect.fn.Return<ReadonlyArray<Prepared>, OfflineRefusal> {
      const entries = A.map(index.entries, (row) =>
        matches(row) ? Prepared.make(Struct.assign(row, { clearing: true, locked: true })) : row
      )
      yield* put(OfflineIndex.make({ active: index.active, entries }))
      return A.filter(entries, matches)
    })
  ).pipe(Effect.flatMap(resume))

/**
 * Only the exact grant the operator disabled or the server revoked may be removed.
 *
 * @category programs
 */
export const disable = (enrollment: Enrollment) =>
  mark((row) => row.enrollment.grant === enrollment.grant && row.enrollment.scope === enrollment.scope)

const accountOf = (session: SessionView) => {
  const keys = A.appendAll(
    session.actor.pipe(A.fromOption, A.map(Member.key)),
    A.flatMap(session.organizations, ({ id, memberId }) =>
      memberId.pipe(
        A.fromOption,
        A.map((member) => Member.key({ organizationId: id, id: member }))
      )
    )
  )
  return readIndex.pipe(
    Effect.map((index) => {
      const own = A.findFirst(index.entries, (entry) => A.contains(keys, entry.member))
      return A.filter(index.entries, (entry) => O.exists(own, (known) => entry.account === known.account))
    })
  )
}

/**
 * Include switched-away memberships found through the signed account handle.
 *
 * @category programs
 */
export const privateProgress = (session: SessionView) =>
  accountOf(session).pipe(
    Effect.map((rows) => ({
      files: A.countBy(rows, (row) => O.isSome(row.file)),
      decisions: A.reduce(rows, 0, (count, row) => count + row.pending)
    }))
  )

/**
 * Fence all of the departing account's prepared memberships in one write before removing any.
 *
 * @category programs
 */
export const forgetPrivate = (session: SessionView) =>
  accountOf(session).pipe(Effect.flatMap((rows) => mark((row) => A.some(rows, (own) => own.account === row.account))))
