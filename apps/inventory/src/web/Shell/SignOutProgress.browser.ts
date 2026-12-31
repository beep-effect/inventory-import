/**
 * Counts work held in this browser and clears the departing person's progress after sign-out.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { sharedStorage } from "@beep/browser/Storage"

import type { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { entriesToSend, tabQueueOf, waitingAtOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import { pendingReviewActs, screenParts } from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { storedFromText, toWaiting } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { ReviewActEntry } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { uploadInProgress } from "@inventory/catalog-web/Upload/UploadProgress.atoms"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { retireProgressWrites } from "@inventory/review/SavedProgress/ProgressWrites.browser"
import { eraseSignedOutFile, savedFileKeys } from "@inventory/review/SavedProgress/SavedFile.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { PrivateFence } from "@/Offline/Cleanup.browser"

import { mayKeepOfflineRecord } from "./OfflineRecord.browser.ts"

const privateFiles = loadChunk(() => import("@/Offline/Cleanup.browser"))

const scopesOf = ({ actor, organizations }: SessionView): ReadonlyArray<ProgressScope> =>
  A.dedupeWith(
    [
      ...actor.pipe(
        A.fromOption,
        A.map(({ id, organizationId }) => ({ memberId: id, organizationId, screen: "" }))
      ),
      ...A.filterMap(
        organizations,
        Filter.fromPredicateOption(({ id, memberId }) =>
          O.map(memberId, (member) => ({ memberId: member, organizationId: id, screen: "" }))
        )
      )
    ],
    (a, b) => a.memberId === b.memberId && a.organizationId === b.organizationId
  )

const keptFor = (scopes: ReadonlyArray<ProgressScope>): ReadonlyArray<string> => {
  const prefixes = A.map(scopes, progressKey)
  return O.match(sharedStorage.keys(), {
    onNone: () => [],
    onSome: (keys) => A.filter(keys, (key) => A.some(prefixes, (own) => Str.startsWith(own)(key)))
  })
}

/**
 * Counts of uploads and review decisions that may be lost when a member signs out.
 *
 * @category models
 */
export interface UnsentProgress {
  readonly files: number
  readonly decisions: number
  /** How many of both belong to the offline import. They stay on the device where its files could not be locked. */
  readonly offline: number
  /** The record of offline files could not be read, so nobody knows whether there is one and what it holds. */
  readonly unavailable: boolean
}

/** What of the offline import would be lost. A browser that never prepared it loads nothing for the answer. */
const offlineProgress = (session: SessionView): Effect.Effect<UnsentProgress> =>
  Effect.suspend(() =>
    mayKeepOfflineRecord()
      ? privateFiles.pipe(
          Effect.flatMap((module) => module.privateProgress(session)),
          Effect.map((held) => ({ ...held, offline: held.files + held.decisions, unavailable: false })),
          Effect.orElseSucceed(() => ({ files: 0, decisions: 0, offline: 0, unavailable: true }))
        )
      : Effect.succeed({ files: 0, decisions: 0, offline: 0, unavailable: false })
  )

/**
 * Files still kept for upload and review commands still awaiting settlement in the browser.
 *
 * @category programs
 */
export const countUnsentProgress = Effect.fnUntraced(function* (input: {
  readonly session: SessionView
  readonly registry: AtomRegistry.AtomRegistry
}): Effect.fn.Return<UnsentProgress> {
  const { registry, session } = input
  const scopes = scopesOf(session)
  const offline = yield* offlineProgress(session)
  if (A.isReadonlyArrayEmpty(scopes)) return offline
  const prefixes = A.map(scopes, progressKey)
  const live = registry.get(entriesToSend)
  const liveKeys = A.filter(live, (key) => A.some(prefixes, (own) => Str.startsWith(own)(key)))
  const keys = A.dedupe(A.appendAll(keptFor(scopes), liveKeys))
  const uploads = A.map(scopes, (scope) => progressKey({ ...scope, screen: "upload" }))
  const heldFiles = yield* savedFileKeys.pipe(Effect.catchTag("FileNotKept", () => Effect.succeed(keys)))
  const activeUpload = O.filter(session.actor, () => registry.get(uploadInProgress)).pipe(
    O.map(({ id, organizationId }) => progressKey({ memberId: id, organizationId, screen: "upload" }))
  )
  const files = A.countBy(uploads, (key) => O.contains(activeUpload, key) || A.some(heldFiles, (held) => held === key))
  const commands = A.flatMap(keys, (key) =>
    O.exists(screenParts(key), ([kind, , entry]) => kind === "import" && entry === "acts")
      ? registry.get(tabQueueOf(key)).pipe(
          O.map(A.filter(ReviewActEntry.isUnsaved)),
          O.orElse(() => sharedStorage.read(key).pipe(O.flatMap(pendingReviewActs))),
          A.fromOption,
          A.flatten
        )
      : []
  )
  const waiting = A.reduce(
    keys,
    0,
    (total, key) =>
      total +
      screenParts(key).pipe(
        O.filter(([kind, , entry]) => kind === "import" && entry === "waiting"),
        O.match({
          onNone: () => 0,
          onSome: () =>
            (HashSet.has(live, key) ? registry.get(waitingAtOf(key)) : storedFromText(sharedStorage.read(key))).pipe(
              toWaiting,
              O.match({
                onNone: () => 0,
                onSome: ({ rows }) => R.size(rows)
              })
            )
        })
      )
  )
  return {
    files: files + offline.files,
    decisions:
      A.length(A.dedupeWith(commands, (a, b) => a.act.commandId === b.act.commandId)) + waiting + offline.decisions,
    offline: offline.offline,
    unavailable: offline.unavailable
  }
})

/**
 * Lock the departing account’s offline files before changing sessions. None where that could not be saved.
 *
 * **Details**
 *
 * `erase` runs after the session change and reports whether erasure finished. `release` runs where the session did not
 * change after all.
 *
 * @category programs
 */
export const fenceSignOut = (session: SessionView): Effect.Effect<O.Option<PrivateFence>> =>
  Effect.suspend(() =>
    mayKeepOfflineRecord()
      ? privateFiles.pipe(
          Effect.flatMap((module) => module.fencePrivate(session)),
          Effect.option
        )
      : Effect.succeedSome({ erase: Effect.succeed(true), release: Effect.void })
  )

/**
 * Erases this member's own progress from local storage and IndexedDB.
 *
 * @category programs
 */
export const forgetSignOutProgress = Effect.fnUntraced(function* (session: SessionView): Effect.fn.Return<void> {
  const retired = yield* Effect.sync(retireProgressWrites)
  if (O.isNone(retired)) yield* Effect.logWarning("The browser could not retire saved progress in other tabs")
  const scopes = scopesOf(session)
  yield* Effect.forEach(
    scopes,
    (scope) =>
      eraseSignedOutFile({ ...scope, screen: "upload" }).pipe(
        Effect.catchTag("FileNotKept", () => Effect.logWarning("The browser could not erase a kept upload"))
      ),
    { concurrency: 1, discard: true }
  )
  const removed = yield* Effect.sync(() => A.map(keptFor(scopes), (key) => sharedStorage.remove(key)))
  if (A.some(removed, O.isNone)) yield* Effect.logWarning("The browser could not erase all saved progress")
})
