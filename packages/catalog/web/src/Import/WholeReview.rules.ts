/**
 * One import's review with every stored item its rows are compared with, read from the model in as many answers as it
 * takes. The one thing not to break: a review is never drawn on a part of the items, since a row whose item is missing
 * would read as new. So the whole is one read: when any of its answers fails, it fails, and is asked for again from
 * the first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import type { AtLeastInput } from "@alchemy.run/domain/Query"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import type { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"

type Client = Pick<Context.Service.Shape<typeof CatalogMemberApi.Client>, "ImportReview" | "ImportReviewItems">
type ReviewError =
  | Effect.Error<ReturnType<Client["ImportReview"]>>
  | Effect.Error<ReturnType<Client["ImportReviewItems"]>>

/**
 * A review that holds every stored item. An answer that may leave some out is no such review, so nothing can draw one.
 *
 * @category models
 */
export type WholeReview = ImportReviewRead & { readonly itemsAfter: O.None<string> }

const isWhole = (read: ImportReviewRead): read is WholeReview => O.isNone(read.itemsAfter)

/**
 * Read one import's review, then the stored items its first answer had no room for, page by page.
 *
 * **Details**
 *
 * The items are read after the review and never before it, so the digest a confirm of it names is never newer than an
 * item on the screen: an item changed in between has the confirm refused.
 *
 * @category programs
 */
export const wholeReview = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly importId: ImportId
  readonly atLeast: AtLeastInput
}): Effect.fn.Return<WholeReview, ReviewError> {
  const { atLeast, client, importId } = input
  const gathered = Effect.fnUntraced(function* (read: ImportReviewRead): Effect.fn.Return<WholeReview, ReviewError> {
    if (isWhole(read)) return read
    const page = yield* client.ImportReviewItems({ importId }, { ...R.getSomes({ after: read.itemsAfter }), atLeast })
    const further = { storedItems: A.appendAll(read.storedItems, page.entries), itemsAfter: O.fromNullOr(page.cursor) }
    return yield* gathered(Struct.assign(read, further))
  })
  return yield* Effect.flatMap(client.ImportReview({ importId }, { atLeast }), gathered)
})
