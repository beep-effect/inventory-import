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

/** The browser Storage read boundary shared by test pages; an absent key is null, and empty text stays text. */
export const StorageTwin = {
  getItem,
  key
}
