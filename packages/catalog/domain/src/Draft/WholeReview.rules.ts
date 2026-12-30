/**
 * One import's review with every stored item its rows are compared with, read from the model in as many answers as it
 * takes. The one thing not to break: a review is never worked out on a part of the items, since a row whose item is
 * missing would read as new. So the whole is one read: when any of its answers fails, it fails, and is asked for again
 * from the first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import type { AtLeastInput } from "@alchemy.run/domain/Query"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import type { CatalogMemberApi } from "../CatalogMember.api.ts"
import type { ImportReviewRead } from "./values/ImportReviewRead.value.ts"

type Client = Pick<Context.Service.Shape<typeof CatalogMemberApi.Client>, "ImportReview" | "ImportReviewItems">
type ReviewError =
  | Effect.Error<ReturnType<Client["ImportReview"]>>
  | Effect.Error<ReturnType<Client["ImportReviewItems"]>>

/**
 * A review that holds every stored item. An answer that may leave some out is no such review, so nothing can be worked
 * out on one.
 *
 * @category models
 */
export type WholeReview = ImportReviewRead & { readonly itemsAfter: O.None<string> }

/**
 * Whether an answer holds every stored item of its review.
 *
 * @category predicates
 */
export const isWhole = (read: ImportReviewRead): read is WholeReview => O.isNone(read.itemsAfter)

/** Which import's review is read, over which client, and what it must hold at least. */
interface Asked {
  readonly client: Client
  readonly importId: ImportId
  readonly atLeast: AtLeastInput
}

/**
 * The read of a whole review whose every answer goes through `each`, which may end one that takes too long or tell its
 * failure another way.
 *
 * **When to use**
 *
 * Use it where one answer has a limit: a limit on the whole read would end the read of a large import each time.
 *
 * @category constructors
 */
export const wholeReviewBy = <E>(
  each: <A>(asked: Effect.Effect<A, ReviewError>) => Effect.Effect<A, E>
): ((input: Asked) => Effect.Effect<WholeReview, E>) =>
  Effect.fnUntraced(function* ({ atLeast, client, importId }: Asked): Effect.fn.Return<WholeReview, E> {
    const gathered = Effect.fnUntraced(function* (read: ImportReviewRead): Effect.fn.Return<WholeReview, E> {
      if (isWhole(read)) return read
      const page = yield* each(
        client.ImportReviewItems({ importId }, { ...R.getSomes({ after: read.itemsAfter }), atLeast })
      )
      const further = {
        storedItems: A.appendAll(read.storedItems, page.entries),
        itemsAfter: O.fromNullOr(page.cursor)
      }
      return yield* gathered(Struct.assign(read, further))
    })
    return yield* Effect.flatMap(each(client.ImportReview({ importId }, { atLeast })), gathered)
  })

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
export const wholeReview = wholeReviewBy<ReviewError>(identity)
