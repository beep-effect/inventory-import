/**
 * The Sort menu: the query's sort keys in priority order, each with its direction (a button that reverses it) and
 * Remove, then "Then sort by" to add a column that can be sorted and is not in the sort yet.
 *
 * @packageDocumentation
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

import { ArrowUpDown } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Label } from "@inventory/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@inventory/ui/components/popover"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { addSortKey, removeSortKey, reverseSortKey } from "../table/QueryEdit.rules.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import type { QueryTable } from "./FilterBar.rules.ts"
import { focusSelectors, found, keepFocus } from "./Focus.runtime.ts"
import { queryWords } from "./QueryWords.data.ts"
import { directionSentence } from "./QueryWords.rules.ts"

/**
 * What {@link SortMenu} takes: the table and the query atom.
 *
 * @category models
 */
export interface SortMenuProps {
  readonly table: QueryTable
  readonly query: Atom.Writable<TableQuery>
}

/**
 * The Sort menu, from an outline button that counts the keys ("Sort · 2").
 *
 * @category components
 */
export const SortMenu = (props: SortMenuProps) => {
  const query = useAtomValue(props.query)
  const setQuery = useAtomSet(props.query)
  const id = React.useId()
  const columnOf = (name: string) => A.findFirst(props.table.columns, (column) => column.property.name === name)
  const unused = A.filter(
    props.table.columns,
    (column) => column.sortable && !A.some(query.orderBy, (key) => key.property === column.property.name)
  )
  const count = query.orderBy.length
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <ArrowUpDown />
          {count === 0 ? queryWords.sort : `${queryWords.sort} · ${count}`}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-labelledby={`${id}-title`}
        className="flex w-80 flex-col gap-3"
      >
        <PopoverHeader>
          <PopoverTitle id={`${id}-title`}>{queryWords.sort}</PopoverTitle>
        </PopoverHeader>
        {count === 0 ? (
          <p className="text-sm text-muted-foreground">{queryWords.noSort}</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {A.map(query.orderBy, (key, index) =>
              O.match(columnOf(key.property), {
                onNone: () => null,
                onSome: (column) => (
                  <li key={key.property} className="flex items-center gap-2 text-sm">
                    <span className="w-4 text-muted-foreground tabular-nums">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{column.label}</span>
                    <Button variant="ghost" size="sm" onClick={() => setQuery((now) => reverseSortKey(now, index))}>
                      {directionSentence(
                        column,
                        O.getOrElse(key.direction, () => "Asc" as const)
                      )}
                      <span className="sr-only">
                        {" "}
                        · {queryWords.reverse} {column.label}
                      </span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-sort-remove={index}
                      onClick={(event) => {
                        const content = event.currentTarget.closest('[data-slot="popover-content"]')
                        setQuery((now) => removeSortKey(now, index))
                        // The key that moves into this place, else the one before, else "Then sort by".
                        keepFocus([
                          found({ selector: focusSelectors.removeSortKey(index), root: content }),
                          found({ selector: focusSelectors.removeSortKey(index - 1), root: content }),
                          found({ selector: `#${CSS.escape(`${id}-then`)}`, root: content })
                        ])
                      }}
                    >
                      {queryWords.remove}
                      <span className="sr-only"> {column.label}</span>
                    </Button>
                  </li>
                )
              })
            )}
          </ol>
        )}
        {A.isReadonlyArrayEmpty(unused) ? null : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-then`}>{count === 0 ? queryWords.sort : queryWords.thenSortBy}</Label>
            <NativeSelect
              id={`${id}-then`}
              className="w-full"
              value=""
              onChange={(event) => {
                const chosen = event.target.value
                pipe(
                  A.findFirst(unused, (column) => column.property.name === chosen),
                  O.map((column) =>
                    setQuery((now) => addSortKey(now, PropertyApiName.make(column.property.name)))
                  )
                )
              }}
            >
              <NativeSelectOption value="" disabled>
                {queryWords.chooseColumn}
              </NativeSelectOption>
              {A.map(unused, (column) => (
                <NativeSelectOption key={column.property.name} value={column.property.name}>
                  {column.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
