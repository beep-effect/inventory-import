import { dual, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"

/** What `items` holds at `key`: an absent key is null, and empty text stays text. */
const getItem: {
  (key: string): (items: Record<string, string>) => string | null
  (items: Record<string, string>, key: string): string | null
} = dual(2, (items: Record<string, string>, key: string): string | null =>
  O.match(R.get(items, key), { onNone: () => null, onSome: (value) => value })
)

/** What Storage.key answers in the storage's enumeration order. */
const key: {
  (index: number): (keys: Iterable<string>) => string | null
  (keys: Iterable<string>, index: number): string | null
} = dual(2, (keys: Iterable<string>, index: number): string | null =>
  O.match(
    Iterable.findFirst(keys, (_, at) => at === index),
    { onNone: () => null, onSome: identity }
  )
)

/**
 * A storage that keeps what it is given in `kept`, as the browser's does: writes and removals change `kept` itself, so
 * the test reads what the page left there; `clear` does nothing.
 */
const storageOf = (kept: Record<string, string>): Storage => ({
  getItem: (at: string) => getItem(kept, at),
  setItem: (at: string, value: string) => {
    kept[at] = value
  },
  removeItem: (at: string) => {
    delete kept[at]
  },
  key: (index: number) => key(R.keys(kept), index),
  get length() {
    return R.size(kept)
  },
  clear: () => undefined
})

/**
 * The browser Storage read boundary shared by test pages, and a whole storage over a record; an absent key is null,
 * and empty text stays text.
 */
export const StorageTwin = {
  getItem,
  key,
  storageOf
}
