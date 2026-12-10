/**
 * The review table's column visibility, file matching, facet filters and row height controls.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { Columns3Icon, Rows2Icon, Rows3Icon } from "lucide-react"

import { Button } from "@inventory/ui/components/button"
import { DataTableFacetedFilter } from "@inventory/ui/components/data-table/data-table-faceted-filter"
import { DataTableViewOptions } from "@inventory/ui/components/data-table/data-table-view-options"
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@inventory/ui/components/menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"
import type { useDataTable } from "@inventory/ui/hooks/use-data-table"

import type { RowView } from "../Draft/values/RowView.value.ts"
import { density as keptDensity } from "../Grid/Density.atoms.ts"
import { Density } from "../Grid/values/Density.value.ts"
import { facetColumn } from "./FacetColumn.rules.ts"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { useControls, useRegionReader } from "./RegionReader.hook.ts"
import type { Region } from "./ReviewRegion.runtime.ts"
import { ToolButton } from "./ToolButton.component.tsx"
import { ColumnMatch } from "./values/ColumnMatch.value.ts"
import type { ReviewColumn } from "./values/ReviewColumn.value.ts"

type ReviewTable = ReturnType<typeof useDataTable<RowView>>["table"]

type MatchingProps = {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly onShowMatching: (() => void) | undefined
  readonly narrow: boolean
}

const isColumnMatchUnmatched = ColumnMatch.guards.Unmatched

function MatchingButton({ columns, onShowMatching, narrow }: MatchingProps) {
  const say = useControls()
  const c = RegionControl.cases
  const unmatched = A.filter(columns, (column) => O.exists(column.match, isColumnMatchUnmatched)).length
  return onShowMatching === undefined ? null : (
    <ToolButton
      label={unmatched > 0 ? say(c.MatchCount.make({ count: unmatched })) : say(c.Matched.make({}))}
      tip={unmatched > 0 ? say(c.MatchHint.make({ count: unmatched })) : say(c.MatchedHint.make({}))}
      variant={unmatched > 0 ? "attention" : "ghost"}
      narrow={narrow}
      onClick={onShowMatching}
    >
      <Columns3Icon aria-hidden />
    </ToolButton>
  )
}

type ReviewTableOptionsColumnsProps = MatchingProps & { readonly table: ReviewTable }

/**
 * Choose visible columns and open file matching when the caller supplies the matching step.
 *
 * @category constructors
 */
export function ReviewTableOptionsColumns({ columns, onShowMatching, narrow, table }: ReviewTableOptionsColumnsProps) {
  const say = useControls()
  const c = RegionControl.cases
  return (
    <>
      {narrow ? null : (
        <DataTableViewOptions
          table={table}
          align="end"
          labels={{
            view: say(c.View.make({})),
            trigger: say(c.ViewColumns.make({})),
            dialog: say(c.Columns.make({})),
            search: say(c.SearchColumns.make({})),
            empty: say(c.NoColumns.make({}))
          }}
        />
      )}
      <MatchingButton columns={columns} onShowMatching={onShowMatching} narrow={narrow} />
    </>
  )
}

type ReviewTableOptionsFacetsProps = { readonly region: Region; readonly table: ReviewTable }

/**
 * Render the table filters for the region's available facets.
 *
 * @category constructors
 */
export function ReviewTableOptionsFacets({ region, table }: ReviewTableOptionsFacetsProps) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const facets = useAtomValue(region.facets)
  return A.isReadonlyArrayEmpty(facets) ? null : (
    <>
      {A.map(facets, (facet) =>
        O.match(O.fromUndefinedOr(table.getColumn(facet.column.id)), {
          onNone: () => null,
          onSome: (column) => (
            <DataTableFacetedFilter
              key={facet.column.id}
              column={facetColumn({
                table,
                column,
                picked: facet.picked,
                pick: (next: unknown) =>
                  region.change((before) => ({
                    facetPicked: {
                      ...before.facetPicked,
                      [facet.column.id]: A.isArray(next) ? A.filter(next, P.isString) : []
                    }
                  }))
              })}
              title={facet.column.label}
              labels={{
                dialog: say(c.FacetFilter.make({ field: facet.column.label })),
                empty: say(c.NoFilterResults.make({})),
                clear: say(c.ClearFilters.make({})),
                selected: (count) => say(c.FacetSelected.make({ count })),
                count: reader.formatters.count
              }}
              options={A.map(facet.options, (option) => ({
                label: option.label,
                value: option.key,
                count: option.n
              }))}
              multiple
            />
          )
        })
      )}
    </>
  )
}

/**
 * Choose the row height used by the review grid.
 *
 * @category constructors
 */
export function ReviewTableOptionsDensity() {
  const say = useControls()
  const c = RegionControl.cases
  const density = useAtomValue(keptDensity)
  const chooseDensity = useAtomSet(keptDensity)
  return (
    <Menu>
      <Tooltip type="description">
        <TooltipTrigger
          render={
            <MenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={say(density === "Compact" ? c.HeightCompact.make({}) : c.HeightComfortable.make({}))}
                />
              }
            />
          }
        >
          {density === "Compact" ? <Rows3Icon aria-hidden /> : <Rows2Icon aria-hidden />}
        </TooltipTrigger>
        <TooltipContent>{say(c.Height.make({}))}</TooltipContent>
      </Tooltip>
      <MenuContent align="end">
        <MenuRadioGroup
          value={density}
          onValueChange={(next) => {
            if (S.is(Density)(next)) chooseDensity(next)
          }}
        >
          {/* Choosing a height closes the menu, as it always has. */}
          <MenuRadioItem value="Compact" closeOnSelect>
            {say(c.Compact.make({}))}
          </MenuRadioItem>
          <MenuRadioItem value="Comfortable" closeOnSelect>
            {say(c.Comfortable.make({}))}
          </MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}
