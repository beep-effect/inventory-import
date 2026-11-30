/**
 * Per-tab keys for the model command queue and cleanup of the old waiting rows at its cutover.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { BrowserStorage } from "@inventory/client/Storage"
import { progressKey } from "@inventory/review/SavedProgress"

import { ReviewActEntry } from "./QueuedReviewAct.schema.ts"
import type { ReviewActSend } from "./reviewActQueue.ts"
import { sendNextAct } from "./reviewActQueue.ts"

/** The queue as a browser keeps it. None is no entry. */
export const StoredReviewQueue = ReviewActEntry.pipe(S.Array, S.OptionFromNullOr).annotate({
  description: "A tab's staged review acts in order, or no saved entry"
})
export type StoredReviewQueue = typeof StoredReviewQueue.Type
export declare namespace StoredReviewQueue {
  export type Encoded = ReadonlyArray<ReviewActEntry.Encoded> | null
}

const QueueText = S.fromJsonString(StoredReviewQueue)

const progressPrefix = progressKey({ organizationId: "", memberId: "", screen: "" })
const escapedScreen = (screen: string): string =>
  Str.slice(Str.length(progressPrefix))(progressKey({ organizationId: "", memberId: "", screen }))

const screenSeparator = escapedScreen(":")

/** Keys from the row-save versions of the draft, including the oldest shared entry. */
export const legacyReviewQueueKeys = (keys: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(keys, (key) => {
    const [namespace, version, , , screen, ...extra] = Str.split(":")(key)
    if (namespace !== "progress" || version !== "v1" || A.isReadonlyArrayNonEmpty(extra)) return false
    return O.exists(O.fromUndefinedOr(screen), (encoded) => {
      const [kind, id, entry] = Str.split(screenSeparator)(encoded)
      return kind === "import" && S.is(ImportId)(id) && entry === "waiting"
    })
  })

/** The queue of one import, for one member of one organization and the tab that made the presses. */
export const reviewQueueKey = (scope: {
  readonly organizationId: string
  readonly memberId: string
  readonly importId: ImportId
  readonly tab: string
}): string => progressKey({ ...scope, screen: `import:${scope.importId}:acts:${scope.tab}` })

/** Discard the obsolete records before restoring the act queue. Browser storage may be unavailable. */
const dropLegacyReviewQueues = (storage: Pick<BrowserStorage, "keys" | "remove">): void => {
  O.map(storage.keys(), (keys) => {
    A.forEach(legacyReviewQueueKeys(keys), (key) => storage.remove(key))
  })
}

/** Open the new queue without reading or migrating any payload belonging to the previous draft. */
export const restoreReviewQueue = Effect.fn("ReviewQueue.restore")(function* (input: {
  readonly key: string
  readonly storage: Pick<BrowserStorage, "keys" | "read" | "remove">
}): Effect.fn.Return<StoredReviewQueue, S.SchemaError> {
  yield* Effect.sync(() => dropLegacyReviewQueues(input.storage))
  const saved = yield* Effect.sync(() => input.storage.read(input.key))
  return yield* O.match(saved, {
    onNone: () => Effect.succeed(O.none<ReadonlyArray<ReviewActEntry>>()),
    onSome: S.decodeEffect(QueueText)
  })
})

/** Persist the exact queue before an act is sent. False means the browser refused to keep it. */
export const saveReviewQueue = Effect.fn("ReviewQueue.save")(function* (input: {
  readonly key: string
  readonly queue: StoredReviewQueue
  readonly storage: Pick<BrowserStorage, "write" | "remove">
}): Effect.fn.Return<boolean, S.SchemaError> {
  if (!O.exists(input.queue, A.isReadonlyArrayNonEmpty)) {
    return yield* Effect.sync(() => O.isSome(input.storage.remove(input.key)))
  }
  const text = yield* S.encodeEffect(QueueText)(input.queue)
  return yield* Effect.sync(() => O.isSome(input.storage.write(input.key, text)))
})

/** A tab's queue must be stored before a command can leave the browser. */
export class ReviewQueueNotKept extends S.TaggedError<ReviewQueueNotKept, { readonly brand: unique symbol }>()(
  "ReviewQueueNotKept",
  {},
  { description: "The browser refused to save a review act before sending it" }
) {}

export declare namespace ReviewQueueNotKept {
  export interface Encoded {
    readonly _tag: "ReviewQueueNotKept"
  }
}

/** Claim the next act so a reload can retry it under the original id. */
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
