/**
 * Reads the keys of an in-memory store a page at a time, as a query with a cursor does.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"

/**
 * Up to `take` keys of the map in their own order, after the key `after` names
 *
 * @category getters
 */
export const idPage = <Id extends string, Value>(input: {
  readonly held: HashMap.HashMap<Id, Value>
  readonly after: O.Option<Id>
  readonly take: number
}): ReadonlyArray<Id> => {
  const ids = input.held.pipe(HashMap.keys, A.fromIterable)
  const later = A.filter(ids, (id) => O.match(input.after, { onNone: () => true, onSome: (last) => id > last }))
  return A.take(A.sort(later, Order.String), input.take)
}
