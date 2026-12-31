/**
 * The columns of the file that are not imported, said the same on every step: each named while they are few, and past
 * that their number, on a button that lists them all.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import { ChevronDownIcon } from "lucide-react"

import type { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Button } from "@inventory/ui/components/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@inventory/ui/components/popover"
import { ScrollArea } from "@inventory/ui/components/scroll-area"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { columnsAreCounted, notImportedSentences } from "./ImportWords.rules.ts"

/**
 * The columns of the file no field reads, those without a value too.
 *
 * @category models
 */
export type NotImportedColumnsProps = { readonly columns: ReadonlyArray<UnusedColumn> }

type NotImportedListProps = NotImportedColumnsProps

type NotImportedColumnsListProps = NotImportedListProps

/**
 * Each column's whole name and how many rows have a value in it, in the order of the file. The list scrolls inside
 * itself.
 *
 * @category constructors
 */
export function NotImportedColumnsList({ columns }: NotImportedColumnsListProps) {
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
  return (
    <ScrollArea aria-label={say(c.UnusedColumnsTitle.make({}))} className="flex max-h-72 flex-col">
      <ul className="flex flex-col gap-2 px-4 pb-3 text-sm">
        {A.map(columns, (column) => (
          <li key={column.index}>
            <span className="block wrap-anywhere">{column.label}</span>
            <span className="block text-muted-foreground tabular-nums">
              {say(c.FilledRows.make({ count: column.filled }))}
            </span>
          </li>
        ))}
      </ul>
    </ScrollArea>
  )
}

/**
 * How many columns are not imported, on a button that opens the list of them. Nothing is drawn while the
 * columns are few enough to be named.
 *
 * @category constructors
 */
export function NotImportedColumns({ columns }: NotImportedColumnsProps) {
  const say = useAtomValue(readerWording).say(reviewScreen)
  const narrow = useAtomValue(isNarrow)
  const c = ReviewScreen.cases
  if (!columnsAreCounted(columns)) return null
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="quiet" size={narrow ? "touch" : "xs"} />}>
        {say(c.UnusedColumns.make({ count: columns.length }))}
        <ChevronDownIcon aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" size="flush">
        <div className="px-4 pt-3 pb-2 text-sm">
          <PopoverTitle>{say(c.UnusedColumnsTitle.make({}))}</PopoverTitle>
        </div>
        <NotImportedColumnsList columns={columns} />
      </PopoverContent>
    </Popover>
  )
}

/**
 * What a step's muted line says before the columns, and the columns.
 *
 * @category models
 */
export type NotImportedColumnsLineProps = NotImportedColumnsProps & { readonly before: ReadonlyArray<string> }

/**
 * The muted line under a step's header: what the step has to say first, then the columns that are not imported, named
 * or counted. Nothing is drawn when there is neither.
 *
 * @category constructors
 */
export function NotImportedColumnsLine({ before, columns }: NotImportedColumnsLineProps) {
  const words = useAtomValue(readerWording)
  const sentences = A.appendAll(before, notImportedSentences({ words, columns }))
  if (A.isReadonlyArrayEmpty(sentences) && A.isReadonlyArrayEmpty(columns)) return null
  return (
    <div className="flex flex-none flex-wrap items-center gap-x-1.5 px-4 pb-2 text-sm text-muted-foreground sm:px-9">
      {A.isReadonlyArrayEmpty(sentences) ? null : (
        <span className="min-w-0 wrap-anywhere">{A.join(sentences, " · ")}</span>
      )}
      <NotImportedColumns columns={columns} />
    </div>
  )
}
