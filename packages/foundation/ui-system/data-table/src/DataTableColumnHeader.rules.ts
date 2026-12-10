/**
 * A heading's facts as its menu reads them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { DataTableColumnHeaderProps, HeadingFormats } from "./DataTableColumnHeader.component.tsx"
import { HeadingFacts } from "./values/HeadingFacts.value.ts"

/**
 * Whether a heading has formats to offer: some given, with one option or more.
 *
 * @category predicates
 */
export const hasFormats = (formats: HeadingFormats | undefined): formats is HeadingFormats =>
  O.exists(O.fromUndefinedOr(formats), (given) => A.isReadonlyArrayNonEmpty(given.options))

/**
 * What a heading offers, read from what it is given: the one place a heading's facts are made, for its menu
 * (`headingEntries`) and for whether it is sized (`resizable`).
 *
 * @category constructors
 */
export const headingFactsOf = (props: DataTableColumnHeaderProps): HeadingFacts =>
  HeadingFacts.make({
    plain: props.plain === true,
    sortable: props.canSort,
    hideable: props.canHide,
    formats: hasFormats(props.formats),
    groups: O.isSome(O.fromUndefinedOr(props.grouping)),
    moveLeft: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.left)),
    moveRight: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.right)),
    pinnable: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.pin)),
    unpinnable: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.unpin))
  })
