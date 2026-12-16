/**
 * What the Items page says instead of asking the server, when its address holds a question the server would refuse:
 * a search or a filter longer than the boxes allow. An address kept from before, typed, or shared can carry one; the
 * page names the limit and offers the way back, never "could not be loaded".
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { maxFilterText } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { maxSearch } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"

/**
 * A search longer than the box allows, said with its length. Nothing when it fits.
 *
 * **Example** (A search longer than the box allows, said with its length)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 *
 * import { searchTooLongSentence } from "@inventory/catalog-web/Items/ItemsAsked.rules"
 *
 * searchTooLongSentence(Str.repeat(201)("x")) // => O.some("A search can be at most 200 characters; this one has 201.")
 * ```
 *
 * @category formatting
 */
export const searchTooLongSentence = (search: string): O.Option<string> =>
  search.length > maxSearch
    ? O.some(`A search can be at most ${maxSearch} characters; this one has ${search.length}.`)
    : O.none()

/**
 * A filter whose text is longer than a filter compares with, said with the longest one's length. Nothing when all fit.
 *
 * **Example** (Reporting a comparison beyond the filter limit)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 *
 * import { filterTooLongSentence } from "@inventory/catalog-web/Items/ItemsAsked.rules"
 *
 * filterTooLongSentence([{ value: Str.repeat(201)("x") }]) // => O.some("A filter can compare at most 200 characters; one here has 201.")
 * ```
 *
 * @category formatting
 */
export const filterTooLongSentence = (filters: ReadonlyArray<Pick<ItemFilter.Encoded, "value">>): O.Option<string> => {
  const longest = A.reduce(
    A.flatMap(filters, (filter) => A.ensure(filter.value)),
    0,
    (most, text) => Math.max(most, text.length)
  )
  return longest > maxFilterText
    ? O.some(`A filter can compare at most ${maxFilterText} characters; one here has ${longest}.`)
    : O.none()
}
