/**
 * Keep one cached value per key for the life of the page. The cache holds a strong reference so a keyed atom keeps
 * its state when nothing else currently holds it.
 *
 * @packageDocumentation
 */

import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"

/**
 * Create one value per key on first use and reuse it on later reads.
 *
 * **Details**
 *
 * For a keyed atom, the cache holds the atom after its last reader leaves. A later reader keeps that atom's state.
 * decision: 2026-11-29-perkey-is-the-one-way-to-key-an-atom
 *
 * **Example** (Keeping the same record for repeated reads of one SKU)
 *
 * ```ts
 * import { perKey } from "@beep/browser/PerKey"
 *
 * const recordOf = perKey((sku: string) => ({ sku }))
 * const first = recordOf("BRK-040")
 * const again = recordOf("BRK-040")
 * const other = recordOf("BRK-041")
 * first === again // => true
 * first === other // => false
 * ```
 *
 * @category combinators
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
