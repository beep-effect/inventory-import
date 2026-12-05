/**
 * The slider filter's state, keyed by the mounted menu or filter.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

/**
 * The column's lowest and highest values as the filter keeps them: read again and kept each time the filter opens,
 * and read as the filter is drawn until it first opens (today's keeps its range the same way).
 */
export const facetedRangeOf = perKey((_instance: string) =>
  Atom.make<O.Option<O.Option<readonly [number, number]>>>(O.none())
)
