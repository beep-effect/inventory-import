import * as O from "effect/Option"
import * as R from "effect/Record"

/** The browser Storage read boundary shared by test pages; an absent key is null, and empty text stays text. */
export const StorageTwin = {
  getItem: (items: Record<string, string>, key: string): string | null =>
    O.match(R.get(items, key), { onNone: () => null, onSome: (value) => value })
}
