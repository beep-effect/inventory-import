/**
 * Builds the phone queue’s decisions, column labels and current card, and chooses where focus goes after a
 * decision.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { queue } from "../Draft/Lines.rules.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import type { Region } from "../Region/ReviewRegion.runtime.ts"
import { FilterId } from "../Region/values/FilterId.value.ts"
import { Card } from "./values/Card.value.ts"
import { Place } from "./values/Place.value.ts"

/**
 * What one queue holds and works out from the region it is in.
 *
 * @category models
 */
export interface Queue {
  readonly place: Atom.Writable<Place>
  /** The decisions the queue goes through: every one, or the rows that cannot be imported as written. */
  readonly decisions: Atom.Atom<ReturnType<typeof queue>>
  /** The column labels by id. */
  readonly labels: Atom.Atom<HashMap.HashMap<string, string>>
  /** The card on screen. `moved` is true when it took another card's place: after a decision, or a step along. */
  readonly card: Atom.Atom<Card>
  /**
   * For `card`: once a card that took another's place is drawn, focus goes to its first button. Not for the first
   * card the queue shows, nor for a card that is still the one on screen.
   */
  readonly focusCard: (now: Card) => void
}

/** What names one decision's card: its group, or its row. */
const cardKey = Entry.match({
  Group: ({ group }) => `g:${group.id}`,
  Row: ({ view }) => view.row.id,
  Kind: () => "",
  Rest: () => ""
})

/**
 * One queue's atoms, worked out from the region it is in.
 *
 * @category constructors
 */
export const makeQueue = (region: Region): Queue => {
  const place = Atom.make(Place.make({}))
  const split = Atom.map(region.ui, (now) => now.split)
  const decisions = Atom.readable((get) =>
    queue({ views: get(region.views), split: get(split), blocked: FilterId.is.Cannot(get(region.filter)) })
  )
  // A tab is another list. While the card is on screen, opening one starts at its first card. The plain list keeps
  // how many rows it draws. The reset waits for the next change, so the first read leaves a card the person moved to.
  const fromFirst = Atom.readable((get) => {
    let current = get.once(region.filter)
    get.subscribe(
      region.filter,
      (next) => {
        if (next === current) return
        current = next
        const now = get.once(place)
        if (now.at === 0) return
        get.set(place, Place.make({ at: 0, shown: now.shown }))
      },
      { immediate: false }
    )
    return current
  })
  return {
    place,
    decisions,
    labels: Atom.map(region.input.columns, (columns) =>
      HashMap.fromIterable(A.map(columns, (column) => [column.id, column.label] as const))
    ),
    card: Atom.readable((get): Card => {
      get(fromFirst)
      const list = get(decisions)
      const lastIndex = Math.max(0, list.length - 1)
      const shown = A.get(list, Math.min(get(place).at, lastIndex))
      const before = get.self<Card>()
      return O.match(shown, {
        onNone: () => Card.make({}),
        onSome: (entry) => {
          const now = cardKey(entry)
          return Card.make({
            key: now,
            moved: Str.isNonEmpty(now) && O.exists(before, (was) => Str.isNonEmpty(was.key) && was.key !== now)
          })
        }
      })
    }),
    // The atoms change before the card is drawn: the focus is put there a frame later, when it is on screen.
    focusCard: (now) => {
      if (!now.moved) return
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(`[data-review-region="${CSS.escape(region.id)}"] [data-card] [data-first-action]`)
          ?.focus()
      )
    }
  }
}
