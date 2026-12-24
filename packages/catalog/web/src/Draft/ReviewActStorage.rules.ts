/**
 * Per-tab keys for the model command queue and cleanup of the old waiting rows at its cutover.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { BrowserStorage } from "@beep/browser/Storage"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RequestId } from "@inventory/kernel/Ids"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { $I } from "../internal/identity.ts"
import { sendNextAct } from "./ReviewActQueue.rules.ts"
import { ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import type { ReviewActSend } from "./values/ReviewActSend.value.ts"
import { StoredReviewQueue } from "./values/StoredReviewQueue.value.ts"

const oldStates: R.ReadonlyRecord<string, string> = {
  waiting: "Waiting",
  sent: "Sent",
  held: "Held",
  notSaved: "NotSaved"
}

const QueueText = S.String.pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({
      decode: (text) =>
        O.match(UnknownValue.FromJson.decodeUnknownOption(text), {
          onNone: () => text,
          onSome: (value) => {
            if (!A.isArray(value)) return text
            const rewritten = UnknownValue.FromJson.encodeOption(
              A.map(value, (entry) => {
                if (!P.isReadonlyObject(entry) || typeof entry.state !== "string") return entry
                return O.match(R.get(oldStates, entry.state), {
                  onNone: () => entry,
                  onSome: (state) => ({ ...entry, state })
                })
              })
            )
            return O.isSome(rewritten) ? rewritten.value : text
          }
        }),
      encode: (text) => text
    })
  ),
  S.decodeTo(StoredReviewQueue.FromJson),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

/**
 * Review acts still awaiting settlement in saved queue text.
 *
 * @category converting
 */
export const pendingReviewActs = (text: string): O.Option<ReadonlyArray<ReviewActEntry>> =>
  O.flatten(QueueText.decodeOption(text))

const progressPrefix = progressKey({ organizationId: "", memberId: "", screen: "" })
const escapedScreen = (screen: string): string =>
  Str.slice(Str.length(progressPrefix))(progressKey({ organizationId: "", memberId: "", screen }))

const screenSeparator = escapedScreen(":")
const escapedPercent = escapedScreen("%")

/** The screen part of a saved-progress key of this version, or None for any other key. */
const screenOf = (key: string): O.Option<string> => {
  const [namespace, version, , , screen, ...extra] = Str.split(":")(key)
  return namespace === "progress" && version === "v1" && A.isReadonlyArrayEmpty(extra)
    ? O.fromUndefinedOr(screen)
    : O.none()
}

/**
 * The parts of the screen a saved-progress key of this version names, each as it was before the key escaped it, or
 * None for any other key. The inverse of the escaping `progressKey` gives a part.
 *
 * **Example** (Recovering an import ID with a literal percent sign)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"
 * import { screenParts } from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
 *
 * const key = progressKey({ organizationId: "org", memberId: "reader", screen: "import:ab%c:waiting:t1" })
 * O.getOrNull(screenParts(key))
 * // => ["import", "ab%c", "waiting", "t1"]
 * ```
 *
 * @category getters
 */
export const screenParts = (key: string): O.Option<ReadonlyArray<string>> =>
  O.map(screenOf(key), (screen) => A.map(Str.split(screenSeparator)(screen), Str.replaceAll(escapedPercent, "%")))

/**
 * Keys from the row-save versions of the draft, including the oldest shared entry.
 *
 * @category getters
 */
export const legacyReviewQueueKeys = (keys: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(keys, (key) =>
    O.exists(screenOf(key), (encoded) => {
      const [kind, id, entry] = Str.split(screenSeparator)(encoded)
      return kind === "import" && ImportId.is(id) && entry === "waiting"
    })
  )

/**
 * The queue of one import, for one member of one organization and the tab that made the presses.
 *
 * @category constructors
 */
export const reviewQueueKey = (
  scope: Omit<ProgressScope, "screen"> & {
    readonly importId: ImportId
    readonly tab: string
  }
): string => progressKey({ ...scope, screen: `import:${scope.importId}:acts:${scope.tab}` })

/**
 * The other tabs' saved queues for the same member and import.
 *
 * @category getters
 */
export const otherReviewQueues = (input: {
  readonly key: string
  readonly tab: string
  readonly storage: Pick<BrowserStorage, "keys">
}): ReadonlyArray<{ readonly tab: string; readonly key: string }> => {
  const prefix = Str.slice(0, Str.length(input.key) - Str.length(escapedScreen(input.tab)))(input.key)
  return O.match(input.storage.keys(), {
    onNone: () => [],
    onSome: (keys) =>
      A.filterMap(
        keys,
        Filter.fromPredicateOption((key) => {
          if (key === input.key || !Str.startsWith(prefix)(key)) return O.none()
          const tab = Str.slice(Str.length(prefix))(key)
          return RequestId.is(tab) ? O.some({ tab, key }) : O.none()
        })
      )
  })
}

/**
 * Whether this tab has a saved review act that still needs to be sent or settled.
 *
 * @category predicates
 */
export const tabHasReviewActs = (input: {
  readonly tab: string
  readonly storage: Pick<BrowserStorage, "keys" | "read">
}): boolean => {
  const { tab, storage } = input
  const start = escapedScreen("import:")
  const end = escapedScreen(`:acts:${tab}`)
  return O.exists(storage.keys(), (keys) =>
    A.some(keys, (key) =>
      O.exists(
        screenOf(key),
        (screen) =>
          Str.startsWith(start)(screen) &&
          Str.endsWith(end)(screen) &&
          ImportId.is(Str.slice(Str.length(start), Str.length(screen) - Str.length(end))(screen)) &&
          storage.read(key).pipe(
            O.flatMap(QueueText.decodeOption),
            O.exists((queue) => O.exists(queue, A.isReadonlyArrayNonEmpty))
          )
      )
    )
  )
}

/** Discard the obsolete records before restoring the act queue. Browser storage may be unavailable. */
const dropLegacyReviewQueues = (storage: Pick<BrowserStorage, "keys" | "remove">): void => {
  O.map(storage.keys(), (keys) => {
    A.forEach(legacyReviewQueueKeys(keys), (key) => storage.remove(key))
  })
}

/**
 * Open the new queue without reading or migrating any payload belonging to the previous draft.
 *
 * @category programs
 */
export const restoreReviewQueue = Effect.fn("ReviewQueue.restore")(function* (input: {
  readonly key: string
  readonly storage: Pick<BrowserStorage, "keys" | "read" | "remove">
}): Effect.fn.Return<StoredReviewQueue, S.SchemaError> {
  yield* Effect.sync(() => dropLegacyReviewQueues(input.storage))
  const saved = yield* Effect.sync(() => input.storage.read(input.key))
  return yield* O.match(saved, {
    onNone: () => Effect.succeed(O.none<ReadonlyArray<ReviewActEntry>>()),
    onSome: QueueText.decodeEffect
  })
})

/**
 * Persist the exact queue before an act is sent. False means the browser refused to keep it.
 *
 * @category programs
 */
export const saveReviewQueue = Effect.fn("ReviewQueue.save")(function* (input: {
  readonly key: string
  readonly queue: StoredReviewQueue
  readonly storage: Pick<BrowserStorage, "write" | "remove">
}): Effect.fn.Return<boolean, S.SchemaError> {
  if (!O.exists(input.queue, A.isReadonlyArrayNonEmpty)) {
    return yield* Effect.sync(() => O.isSome(input.storage.remove(input.key)))
  }
  const text = yield* QueueText.encodeEffect(input.queue)
  return yield* Effect.sync(() => O.isSome(input.storage.write(input.key, text)))
})

/**
 * The browser refused to save a review act before sending it
 *
 * **Details**
 *
 * A tab's queue must be stored before a command can leave the browser.
 *
 * @see {@link ReviewQueueNotKept.Encoded} for the `_tag` field
 * @category errors
 */
export class ReviewQueueNotKept extends S.TaggedError<ReviewQueueNotKept, { readonly brand: unique symbol }>(
  $I.id("ReviewQueueNotKept")
)("ReviewQueueNotKept", {}, { description: "The browser refused to save a review act before sending it" }) {}

export declare namespace ReviewQueueNotKept {
  /**
   * The encoded form accepted by the `ReviewQueueNotKept` schema.
   *
   * @see {@link ReviewQueueNotKept} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ReviewQueueNotKept"
  }
}

/**
 * Claim the next act so a reload can retry it under the original id.
 *
 * @category programs
 */
export const claimReviewAct = Effect.fn("ReviewQueue.claim")(function* (input: {
  readonly key: string
  readonly queue: ReadonlyArray<ReviewActEntry>
  readonly storage: Pick<BrowserStorage, "write" | "remove">
}): Effect.fn.Return<O.Option<ReviewActSend>, S.SchemaError | ReviewQueueNotKept> {
  const next = sendNextAct(input.queue)
  if (O.isNone(next)) return next
  const kept = yield* saveReviewQueue({ key: input.key, queue: O.some(next.value.queue), storage: input.storage })
  if (!kept) return yield* ReviewQueueNotKept.make({})
  return next
})
