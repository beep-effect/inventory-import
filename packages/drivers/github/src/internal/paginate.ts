/**
 * The one pagination engine of the package: a page source, the walk that turns it into a stream of items, and a
 * source over an array already collected.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Stream from "effect/Stream"

import type { GitHubError } from "../GitHubError.rules.ts"

/**
 * A source of pages, whatever they come from.
 *
 * **Details**
 *
 * The seam that lets the live client and the fixture double share one traversal. `next` yields the next page, or
 * `Option.none()` when the traversal is finished; it is called at most once per page and never again after it
 * reports completion.
 *
 * A source is **single-use**: it holds the cursor. {@link paginate} therefore takes a factory, so running the same
 * `Stream` twice runs two traversals rather than resuming an exhausted one.
 *
 * @category models
 */
export interface PageSource<A> {
  /** The next page, or `Option.none()` once the traversal is finished. */
  readonly next: Effect.Effect<O.Option<ReadonlyArray<A>>, GitHubError>
}

/**
 * Walk a {@link PageSource} into a stream of its items.
 *
 * **Details**
 *
 * **This is the only pagination implementation in the package**, and it is why the fixture double cannot drift from
 * the live client: both build a `PageSource` and hand it here, so `maxPages` and item flattening have exactly one
 * behavior.
 *
 * `maxPages` bounds **requests, not items**: the walk stops issuing them rather than fetching everything and
 * slicing.
 *
 * **Example** (Stop after the first page)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Stream from "effect/Stream"
 *
 * import { fromArray, paginate } from "./paginate.ts"
 *
 * const items = paginate(() => fromArray([1, 2, 3], 2), 1)
 * items.pipe(Stream.runCollect, Effect.runSync) // => [1, 2]
 * ```
 *
 * @category constructors
 */
export const paginate: {
  /**
   * Data-last: give the page budget first, then the source factory.
   *
   * **Example** (Bound a walk before naming its source)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Stream from "effect/Stream"
   *
   * import { fromArray, paginate } from "./paginate.ts"
   *
   * const firstTwoPages = paginate(2)
   * firstTwoPages(() => fromArray([1, 2, 3, 4, 5], 2)).pipe(Stream.runCollect, Effect.runSync) // => [1, 2, 3, 4]
   * ```
   */
  (maxPages: number | undefined): <A>(openSource: () => PageSource<A>) => Stream.Stream<A, GitHubError>
  /**
   * Data-first: the source factory and the page budget in one call.
   *
   * **Example** (Walk every page)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Stream from "effect/Stream"
   *
   * import { fromArray, paginate } from "./paginate.ts"
   *
   * paginate(() => fromArray([1, 2, 3], 2), undefined).pipe(Stream.runCollect, Effect.runSync) // => [1, 2, 3]
   * ```
   */
  <A>(openSource: () => PageSource<A>, maxPages: number | undefined): Stream.Stream<A, GitHubError>
} = dual(2, <A>(openSource: () => PageSource<A>, maxPages: number | undefined): Stream.Stream<A, GitHubError> =>
  Stream.suspend(() => {
    const source = openSource()
    return Stream.paginate(0, (pagesTaken: number) =>
      source.next.pipe(
        Effect.map((page): readonly [ReadonlyArray<A>, O.Option<number>] => {
          if (O.isNone(page)) {
            return [[], O.none<number>()] as const
          }
          const taken = pagesTaken + 1
          const exhausted = P.isNotUndefined(maxPages) && taken >= maxPages
          return [page.value, exhausted ? O.none<number>() : O.some(taken)] as const
        })
      )
    )
  })
)

/**
 * A {@link PageSource} over an already-collected array, sliced into pages.
 *
 * **Details**
 *
 * What the fixture double records. Slicing here rather than inside the double keeps "what is a page" in one place: a
 * recorded fixture of 250 items with `perPage: 100` pages exactly as GitHub would, so a test can assert a caller's
 * `maxPages` truncation against real page boundaries. A page shorter than `perPage` ends the collection, as GitHub's
 * last page does.
 *
 * **Example** (Page a short collection, and an empty one)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as Stream from "effect/Stream"
 *
 * import { fromArray, paginate } from "./paginate.ts"
 *
 * paginate(() => fromArray([1, 2, 3], 2), undefined).pipe(Stream.runCollect, Effect.runSync) // => [1, 2, 3]
 * fromArray([], 2).next.pipe(Effect.runSync, O.isNone) // => true
 * ```
 *
 * @category constructors
 */
export const fromArray: {
  /**
   * Data-last: give the page size first, then the items.
   *
   * **Example** (Fix a page size before the items)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Stream from "effect/Stream"
   *
   * import { fromArray, paginate } from "./paginate.ts"
   *
   * const pagesOfTwo = fromArray(2)
   * paginate(() => pagesOfTwo([1, 2, 3]), 1).pipe(Stream.runCollect, Effect.runSync) // => [1, 2]
   * ```
   */
  (perPage: number): <A>(items: ReadonlyArray<A>) => PageSource<A>
  /**
   * Data-first: the items and the page size in one call.
   *
   * **Example** (Read the first page of a recorded array)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { fromArray } from "./paginate.ts"
   *
   * fromArray([1, 2, 3], 2).next.pipe(Effect.runSync, O.isSome) // => true
   * ```
   */
  <A>(items: ReadonlyArray<A>, perPage: number): PageSource<A>
} = dual(2, <A>(items: ReadonlyArray<A>, perPage: number): PageSource<A> => {
  let offset = 0
  let finished = false
  const next: PageSource<A>["next"] = Effect.sync(() => {
    if (finished) return O.none()
    const rest = A.drop(items, offset)
    const page = A.take(rest, perPage)
    offset += perPage
    if (A.length(page) < perPage) finished = true
    return A.isReadonlyArrayEmpty(page) ? O.none() : O.some(page)
  })
  return { next }
})
