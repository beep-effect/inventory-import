/**
 * Today's phone cards (`data-table-cards.tsx`), carried: the rows as cards for a page as narrow as a phone, the first
 * shown column as the card's heading and every other as a labelled line, a line with nothing to say left out, so
 * nothing is wider than the screen. The rows and their lines come in drawn; the cards know no table.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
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
 * What {@link DataTableCards} takes.
 *
 * @category models
 */
export interface DataTableCardsProps {
  /** What the cards hold, for the scroll region. */
  readonly label: string
  /** Shown in place of cards when no row is left. */
  readonly empty: React.ReactNode
  readonly rows: ReadonlyArray<CardRow>
}

/**
 * The rows as cards.
 *
 * @category components
 */
export const DataTableCards = (props: DataTableCardsProps) => (
  // `relative` keeps visually hidden text (absolutely placed) inside this scroller, not the page.
  <div role="region" aria-label={props.label} tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto border-y">
    {A.isReadonlyArrayEmpty(props.rows) ? (
      <p className="px-4 py-8 text-center text-sm text-muted-foreground">{props.empty}</p>
    ) : (
      <ul className="flex flex-col">
        {A.map(props.rows, (row) => (
          <li key={row.key} className="flex flex-col gap-1 border-b px-4 py-3 sm:px-9">
            <span className="font-semibold break-words">{row.heading}</span>
            <dl className="grid grid-cols-label-value items-center gap-x-3 gap-y-1 text-sm">
              {A.map(row.lines, (line) => (
                <div key={line.id} className="contents">
                  <dt className="text-muted-foreground">{line.label}</dt>
                  <dd className="min-w-0 break-words">{line.content}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    )}
  </div>
)
