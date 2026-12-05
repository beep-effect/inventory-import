/**
 * Checks that each catalog column has a unique name and offers only comparisons supported by its type. Only select
 * columns may list possible values.
 *
 * **Details**
 *
 * decision: 2026-12-01-schemas-admitting-impossible-states-tightened-stored-data-read-leniently
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { operatorsFor } from "@inventory/catalog-contract/Assistant/View.read"
import type { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"

/** A column as a request carries it: sortable, hideable, no filter and no values unless said. */
const column = (
  input: Partial<CatalogColumn.Encoded> & Pick<CatalogColumn.Encoded, "id" | "label" | "type">
): CatalogColumn.Encoded => ({ sortable: true, hideable: true, operators: [], values: [], ...input })

/** The Items page's kinds of column, each offering every comparison its type allows. */
const wellFormed: ColumnCatalog.Encoded = [
  column({ id: "name", label: "Name", type: "Text", operators: operatorsFor.Text }),
  column({ id: "unitCost", label: "Unit cost", type: "Number", operators: operatorsFor.Number }),
  column({ id: "counted", label: "Counted", type: "Boolean", operators: operatorsFor.Boolean }),
  column({ id: "uom", label: "UoM", type: "Select", operators: operatorsFor.Select, values: ["Each", "Box"] })
]

describe("a column catalog", () => {
  it.effect(
    "reads one whose columns each offer what their type allows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const catalog = yield* S.decodeEffect(ColumnCatalog)(wellFormed)
      expect(A.map(catalog, (one) => one.id)).toStrictEqual(["name", "unitCost", "counted", "uom"])
    })
  )

  it.effect.each([
    {
      refused: "a boolean column offering gt",
      catalog: [column({ id: "counted", label: "Counted", type: "Boolean", operators: ["eq", "gt"] })]
    },
    {
      refused: "a text column offering inArray",
      catalog: [column({ id: "name", label: "Name", type: "Text", operators: ["inArray"] })]
    },
    {
      refused: "a select column offering iLike",
      catalog: [column({ id: "uom", label: "UoM", type: "Select", operators: ["iLike"], values: ["Each"] })]
    },
    {
      refused: "a text column listing values",
      catalog: [column({ id: "name", label: "Name", type: "Text", values: ["Bolt"] })]
    },
    {
      refused: "a number column listing values",
      catalog: [column({ id: "unitCost", label: "Unit cost", type: "Number", values: ["1"] })]
    },
    {
      refused: "one id twice, even with the same entry",
      catalog: [
        column({ id: "name", label: "Name", type: "Text" }),
        column({ id: "name", label: "Name", type: "Text" })
      ]
    },
    {
      refused: "one id twice, sortable in one entry and not the other",
      catalog: [
        column({ id: "name", label: "Name", type: "Text", sortable: true }),
        column({ id: "name", label: "Name", type: "Text", sortable: false })
      ]
    }
  ])("refuses $refused", ({ catalog }) => S.decodeEffect(ColumnCatalog)(catalog).pipe(Effect.flip))
})
