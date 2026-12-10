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
  /**
   * Data-last: the title property first, for a pipe over the drawn columns.
   *
   * **Example** (Find the title moved to the second column)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { titleAt } from "@inventory/data-table/TitleColumn.rules"
   * import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
   *
   * const place = pipe([O.some("sku"), O.some("name")], titleAt("name"))
   * place // => TitlePlace.cases.Drawn.make({ at: 1 })
   * ```
   */
  (title: string): (drawn: ReadonlyArray<O.Option<string>>) => TitlePlace
  /**
   * Data-first: the drawn columns and the title property.
   *
   * **Example** (Fall back to the first column)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { titleAt } from "@inventory/data-table/TitleColumn.rules"
   * import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
   *
   * const place = titleAt([O.none(), O.some("sku")], "name")
   * place // => TitlePlace.cases.Undrawn.make({})
   * ```
   */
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
  /**
   * Data-last: the column's index first, for a pipe over a place.
   *
   * **Example** (Ask of the second column)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { isTitleColumn } from "@inventory/data-table/TitleColumn.rules"
   * import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
   *
   * pipe(TitlePlace.cases.Drawn.make({ at: 1 }), isTitleColumn(1)) // => true
   * ```
   */
  (index: number): (place: TitlePlace) => boolean
  /**
   * Data-first: the place and the column's index.
   *
   * **Example** (The first column stands for an undrawn title)
   *
   * ```ts
   * import { isTitleColumn } from "@inventory/data-table/TitleColumn.rules"
   * import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
   *
   * isTitleColumn(TitlePlace.cases.Undrawn.make({}), 0) // => true
   * ```
   */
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
  /**
   * Data-last: the place first, for a reader asked of each list of drawn columns.
   *
   * **Example** (Pick the title among the headings)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { titleColumnIn } from "@inventory/data-table/TitleColumn.rules"
   * import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
   *
   * const titleOf = titleColumnIn(TitlePlace.cases.Drawn.make({ at: 1 }))
   * titleOf(["SKU", "Name"]) // => O.some("Name")
   * ```
   */
  (place: TitlePlace): <A>(drawn: ReadonlyArray<A>) => O.Option<A>
  /**
   * Data-first: the drawn columns and the place.
   *
   * **Example** (No column drawn)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { titleColumnIn } from "@inventory/data-table/TitleColumn.rules"
   * import { TitlePlace } from "@inventory/data-table/values/TitlePlace.value"
   *
   * titleColumnIn([], TitlePlace.cases.Undrawn.make({})) // => O.none()
   * ```
   */
  <A>(drawn: ReadonlyArray<A>, place: TitlePlace): O.Option<A>
} = dual(2, <A>(drawn: ReadonlyArray<A>, place: TitlePlace): O.Option<A> =>
  TitlePlace.match(place, {
    Drawn: ({ at }) => A.get(drawn, at),
    Undrawn: () => A.head(drawn)
  })
)
