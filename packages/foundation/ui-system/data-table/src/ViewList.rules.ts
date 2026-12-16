/**
 * The View list's order, pure: while its search box holds any text the list draws its columns ranked by the search;
 * empty, in the table's order.
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

/**
 * Whether the View list is ranked by its search: any text, a space included, ranks it (the list's own test is that the
 * text is not empty); an empty box puts it back in the table's order, and the list is drawn afresh so that it shows
 * that order rather than the one the last search left.
 *
 * @category predicates
 */
export const rankedBySearch = (search: string): boolean => Str.isNonEmpty(search)
