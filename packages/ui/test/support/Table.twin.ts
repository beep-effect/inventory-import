import * as O from "effect/Option"

import type { RowData, TableFeatures, TableOptions } from "@tanstack/react-table"
import { useTable } from "@tanstack/react-table"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

/** Builds the real TanStack table and its React reactivity bindings without mounting a DOM. */
export const makeTable = <Features extends TableFeatures, Row extends RowData>(
  options: TableOptions<Features, Row>
) => {
  let held: O.Option<ReturnType<typeof useTable<Features, Row>>> = O.none()
  function Fixture() {
    held = O.some(useTable<Features, Row>(options))
    return null
  }
  ReactDOMServer.renderToStaticMarkup(React.createElement(Fixture))
  return O.getOrThrow(held)
}
