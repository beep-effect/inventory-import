/**
 * Selection helpers shared by menus that pick a table column from a searchable field list.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

/**
 * Forward a non-empty picked field id from a single-select faceted list.
 *
 * @category combinators
 */
export const onFieldPicked =
  (onPick: (columnId: string) => void) =>
  (picked: string | ReadonlyArray<string> | null | undefined): void => {
    O.fromNullishOr(picked).pipe(
      O.filter(P.isString),
      O.filter(Str.isNonEmpty),
      O.match({ onNone: () => undefined, onSome: onPick })
    )
  }
