/**
 * The items of a wink collection (a document's tokens or sentences) read into an array, in the order wink visits them.
 *
 * **Details**
 *
 * wink offers its collections only through a callback walk; every service that needs the items as values reads them
 * through this one walk.
 *
 * @packageDocumentation
 */

import * as MutableList from "effect/MutableList"

/**
 * Read every item a wink collection visits, in its order.
 *
 * **Example** (Reading a walked collection)
 *
 * ```ts
 * import { itemsOf } from "./items.ts"
 *
 * itemsOf({
 *   each: (visit: (item: string) => void) => {
 *     visit("Ada")
 *     visit("wrote")
 *   }
 * }) // => ["Ada", "wrote"]
 * ```
 *
 * @category getters
 */
export const itemsOf = <A>(collection: { readonly each: (visit: (item: A) => void) => void }): ReadonlyArray<A> => {
  const items = MutableList.make<A>()
  collection.each((item: A) => {
    MutableList.append(items, item)
  })
  return MutableList.takeAll(items)
}
