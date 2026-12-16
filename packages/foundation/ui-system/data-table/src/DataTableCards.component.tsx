/**
 * Today's phone cards (`data-table-cards.tsx`), carried: the rows as cards for a page as narrow as a phone, the first
 * shown column as the card's heading and every other as a labelled line, a line with nothing to say left out, so
 * nothing is wider than the screen; after the cards, one block of the same shape (the totals). Where the rows are
 * grouped, each group's heading comes above its cards, a step in a level. The rows and their lines come in drawn; the
 * cards know no table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"

import type * as React from "react"

/**
 * One line of a card: the column's heading and the cell.
 *
 * @category models
 */
export interface CardLine {
  readonly id: string
  readonly label: string
  readonly content: React.ReactNode
}

/**
 * One card: its row's key, the first column's cell as its heading, and its lines.
 *
 * @category models
 */
export interface CardRow {
  readonly key: string
  readonly heading: React.ReactNode
  readonly lines: ReadonlyArray<CardLine>
}

/**
 * A group's heading among the cards: its key, how deep it is, and its button.
 *
 * @category models
 */
export interface CardGroup {
  readonly key: string
  readonly depth: number
  readonly heading: React.ReactNode
}

/**
 * What {@link DataTableCards} takes.
 *
 * @category models
 */
export interface DataTableCardsProps {
  /** What the cards hold, for the scroll region. */
  readonly label: string
  /** Shown in place of cards when no row is left. */
  readonly empty: React.ReactNode
  /** The cards, and where the rows are grouped each group's heading above its cards. */
  readonly rows: ReadonlyArray<CardRow | CardGroup>
  /** One block after the cards, a card's shape: its heading and its labelled lines (the row count and the totals). */
  readonly after?: {
    readonly heading: React.ReactNode
    readonly lines: ReadonlyArray<CardLine>
  }
}

// A card's labelled lines.
const Lines = (props: { readonly lines: ReadonlyArray<CardLine> }) => (
  <dl className="grid grid-cols-label-value items-center gap-x-3 gap-y-1 text-sm">
    {A.map(props.lines, (line) => (
      <div key={line.id} className="contents">
        <dt className="text-muted-foreground">{line.label}</dt>
        <dd className="min-w-0 break-words">{line.content}</dd>
      </div>
    ))}
  </dl>
)

// The custom properties a style sets, the one way a value worked out on screen reaches a class.
type StyleVariables = R.ReadonlyRecord<`--${string}`, string>

// A group's heading, a step in a level: its start padding grows by a rem a level.
const GroupHeading = (props: { readonly depth: number; readonly children: React.ReactNode }) => {
  const indent: StyleVariables = { "--group-indent": `calc(${props.depth}rem + 0.75rem)` }
  return (
    <li className="border-b py-1 ps-(--group-indent) pe-3 sm:pe-8" style={indent}>
      {props.children}
    </li>
  )
}

/**
 * The rows as cards.
 *
 * @category constructors
 */
export const DataTableCards = (props: DataTableCardsProps) => (
  // `relative` keeps visually hidden text (absolutely placed) inside this scroller, not the page.
  <div role="region" aria-label={props.label} tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto border-y">
    {A.isReadonlyArrayEmpty(props.rows) ? (
      <p className="px-4 py-8 text-center text-sm text-muted-foreground">{props.empty}</p>
    ) : (
      <ul className="flex flex-col">
        {A.map(props.rows, (row) =>
          P.hasProperty(row, "lines") ? (
            <li key={row.key} className="flex flex-col gap-1 border-b px-4 py-3 sm:px-9">
              <span className="font-semibold break-words">{row.heading}</span>
              <Lines lines={row.lines} />
            </li>
          ) : (
            <GroupHeading key={row.key} depth={row.depth}>
              {row.heading}
            </GroupHeading>
          )
        )}
      </ul>
    )}
    {props.after === undefined ? null : (
      <div className="flex flex-col gap-1 px-4 py-3 tabular-nums sm:px-9">
        <span className="text-sm">{props.after.heading}</span>
        <Lines lines={props.after.lines} />
      </div>
    )}
  </div>
)
