import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

/** What `items` holds at `key`: an absent key is null, and empty text stays text. */
const getItem: {
  (key: string): (items: Record<string, string>) => string | null
  (items: Record<string, string>, key: string): string | null
} = dual(2, (items: Record<string, string>, key: string): string | null =>
  O.match(R.get(items, key), { onNone: () => null, onSome: (value) => value })
)

/** The browser Storage read boundary shared by test pages; an absent key is null, and empty text stays text. */
export const StorageTwin = {
  getItem
}
