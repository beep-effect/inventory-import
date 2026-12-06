/**
 * A browser storage for tests in Node, kept in a plain record the test can read and set.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

/**
 * A storage that keeps what it is given in `kept`, as the browser's does.
 *
 * **Details**
 *
 * Writes and removals change `kept` itself, so the test reads what the page left there; `clear` does nothing.
 *
 * @category constructors
 */
export const storageOf = (kept: Record<string, string>): Storage => ({
  getItem: (key: string) => O.match(R.get(kept, key), { onNone: () => null, onSome: (value) => value }),
  setItem: (key: string, value: string) => {
    kept[key] = value
  },
  removeItem: (key: string) => {
    delete kept[key]
  },
  key: (index: number) => O.match(A.get(R.keys(kept), index), { onNone: () => null, onSome: (key) => key }),
  get length() {
    return R.size(kept)
  },
  clear: () => undefined
})
