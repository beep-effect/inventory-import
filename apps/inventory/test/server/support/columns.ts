/**
 * The Items table's columns as a request for a view carries them: the catalog every answer is checked against.
 *
 * @packageDocumentation
 */

import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"

// literal-case: property names on the referenced type.
const column = (input: Partial<CatalogColumn> & Pick<CatalogColumn, "id" | "label" | "type">): CatalogColumn =>
  CatalogColumn.make({
    sortable: true,
    hideable: true,
    operators: [],
    values: [],
    ...input
  })

/** The Items table's columns, as the page hands them over. */
export const items: ColumnCatalog = [
  column({ id: "name", label: "Name", type: "Text", hideable: false, operators: ["iLike", "notILike"] }),
  column({ id: "code", label: "Code", type: "Text", operators: ["iLike"] }),
  column({
    id: "unit",
    label: "Unit",
    type: "Select",
    operators: ["inArray", "notInArray"],
    values: ["Each", "Box", "kg"]
  }),
  column({ id: "counted", label: "Count", type: "Boolean", operators: ["eq"] }),
  column({ id: "price", label: "Price", type: "Number", operators: ["lt", "gt", "isEmpty"] }),
  column({ id: "note", label: "Note", type: "Text", sortable: false, operators: ["iLike"] })
]
