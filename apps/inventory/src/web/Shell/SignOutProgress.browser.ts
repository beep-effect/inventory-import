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
import { browserWindow } from "@beep/browser/Window"

import type { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { entriesToSend, tabQueueOf, waitingAtOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import { pendingReviewActs, screenParts } from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { storedFromText, toWaiting } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { uploadInProgress } from "@inventory/catalog-web/Upload/UploadProgress.atoms"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { retireProgressWrites } from "@inventory/review/SavedProgress/ProgressWrites.browser"
import { eraseSignedOutFile, savedFileKeys } from "@inventory/review/SavedProgress/SavedFile.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

const privateFiles =
  import.meta.env.MODE === "offline-rehearsal" &&
  O.exists(browserWindow(), (page) => page.location.hostname === "127.0.0.1")
    ? O.some(loadChunk(() => import("@/Offline/Cleanup.browser")))
    : O.none()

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
  readonly unavailable?: true
}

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
  const local =
    import.meta.env.MODE === "offline-rehearsal" && O.isSome(privateFiles)
      ? yield* privateFiles.value.pipe(
          Effect.flatMap((module) => module.privateProgress(session)),
          Effect.option
        )
      : O.some({ files: 0, decisions: 0 })
  if (O.isNone(local)) return { files: 0, decisions: 0, unavailable: true }
  if (A.isReadonlyArrayEmpty(scopes)) return local.value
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
    files: files + local.value.files,
    decisions:
      A.length(A.dedupeWith(commands, (a, b) => a.act.commandId === b.act.commandId)) + waiting + local.value.decisions
  }
})

/**
 * Persist the departing account’s cleanup request before changing sessions. A missing result stops sign-out.
 * The returned action runs after the session change and reports whether erasure finished.
 *
 * @category programs
 */
export const fenceSignOut = (session: SessionView) =>
  import.meta.env.MODE === "offline-rehearsal" && O.isSome(privateFiles)
    ? privateFiles.value.pipe(
        Effect.flatMap((module) => module.fencePrivate(session)),
        Effect.option
      )
    : Effect.succeedSome(Effect.succeed(true))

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
