/**
 * `perKey`, the one way to key an atom (explorations/module-taxonomy/decisions/2026-11-29-perkey-is-the-one-way-to-key-
 * an-atom.md). The one thing a reader must not break: every entry is held with an ordinary reference for the life of the
 * page, so a keyed atom's state never disappears while the page is open; `Atom.family` holds its entries weakly, and a
 * read made anew after a garbage collection starts empty. `laws atom-builds` finds this file from its code and lets
 * `Atom.family` be called only in this package.
 *
 * @packageDocumentation
 */

import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"

/**
 * One atom per key, made on first use and held with an ordinary reference (`Atom.family` holds them weakly, and a
 * read made anew after a garbage collection starts empty). For reads per import: a tab opens a handful.
 *
 * @example const recordOf = perKey((code: string) => catalogApi.query((api) => api.items.record({ params: { code } })))
 */
export const perKey = <K, A>(make: (key: K) => A): ((key: K) => A) => {
  const made = MutableHashMap.empty<K, A>()
  return (key) =>
    made.pipe(
      MutableHashMap.get(key),
      O.match({
        onSome: (made) => made,
        onNone: () => {
          const atom = make(key)
          MutableHashMap.set(made, key, atom)
          return atom
        }
      })
    )
}
