/**
 * Which drawn column is the table's title column: the one a card is headed by, under which a group's button and the
 * totals' row count sit (decided: a group's name and the row count sit under the Name column), wherever a person
 * moved or pinned it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { TitlePlace } from "./values/TitlePlace.value.ts"

/**
 * The place of the title column among the drawn columns, each given as the property it shows (none for a column the
 * screen draws, which shows no property): `Drawn` where the title property is drawn, else `Undrawn`, where the first
 * column stands for it, as before the title column could be moved. A card is headed by the column at that place, a
 * group's button and the totals' row count are drawn in it.
 *
 * @category getters
 */
export const titleAt: {
  (title: string): (drawn: ReadonlyArray<O.Option<string>>) => TitlePlace
  (drawn: ReadonlyArray<O.Option<string>>, title: string): TitlePlace
} = dual(2, (drawn: ReadonlyArray<O.Option<string>>, title: string): TitlePlace =>
  A.findFirstIndex(drawn, (property) => O.exists(property, (name) => name === title)).pipe(
    O.match({
      onSome: (at) => TitlePlace.cases.Drawn.make({ at }),
      onNone: () => TitlePlace.cases.Undrawn.make({})
    })
  )
)

/**
 * Whether the column at a place among the drawn columns is the title column: the place the title is drawn at, or the
 * first column where it is not drawn.
 *
 * @category predicates
 */
export const isTitleColumn: {
  (index: number): (place: TitlePlace) => boolean
  (place: TitlePlace, index: number): boolean
} = dual(2, (place: TitlePlace, index: number): boolean =>
  TitlePlace.match(place, {
    Drawn: ({ at }) => index === at,
    Undrawn: () => index === 0
  })
)

/**
 * The title column among the drawn columns: the one at the place the title is drawn, or the first where it is not
 * drawn; none where no column is drawn.
 *
 * @category getters
 */
export const titleColumnIn: {
  (place: TitlePlace): <A>(drawn: ReadonlyArray<A>) => O.Option<A>
  <A>(drawn: ReadonlyArray<A>, place: TitlePlace): O.Option<A>
} = dual(2, <A>(drawn: ReadonlyArray<A>, place: TitlePlace): O.Option<A> =>
  TitlePlace.match(place, {
    Drawn: ({ at }) => A.get(drawn, at),
    Undrawn: () => A.head(drawn)
  })
)
