/**
 * The opening view and request derived from a table definition.
 *
 * @packageDocumentation
 */

/** The layout and facet requests read from a checked table's opening. */
import * as A from "effect/Array"

import { NumericKind } from "@beep/table-schema/DataTypeValues"
import { FacetRequest } from "@beep/table-schema/Facet"
import type { TableDefinition } from "@beep/table-schema/TableDefinition"
import { ColumnLayout } from "@beep/table-schema/TableView"

import type { DefinedTable } from "./Table.ts"

/**
 * The definition's layout in display order, used to open and reset the view.
 *
 * @category projections
 */
export const layoutOf = (definition: TableDefinition): A.NonEmptyReadonlyArray<ColumnLayout> =>
  A.map(definition.columns, ({ property, opening: { width, stepsAside, pin } }) =>
    ColumnLayout.make({ property, width, stepsAside, pin })
  )

/**
 * Lists each quick or listed column once, then asks numeric ranges for their bounds. The date control uses a calendar.
 *
 * @category projections
 */
export const facetRequestsOf = <Row>(table: DefinedTable<Row>): ReadonlyArray<FacetRequest> => {
  const { columns, opening } = table.definition
  const listed = A.map(
    A.filter(columns, (column) => column.opening.listed),
    (column) => column.property
  )
  const bounded = A.filter(opening.rangeFilters, (property) =>
    A.some(
      table.columns,
      (column) =>
        column.property.name === property && A.contains(NumericKind.literals, column.property.definition.dataType.type)
    )
  )
  return A.appendAll(
    A.map(A.union(opening.quickFacets, listed), (property) => FacetRequest.cases.Values.make({ property })),
    A.map(bounded, (property) => FacetRequest.cases.Bounds.make({ property }))
  )
}
