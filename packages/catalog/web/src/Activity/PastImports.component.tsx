/**
 * The Activity page's "Imports" list: every confirmed import, even one that changed nothing, each a link back to its
 * result. The one thing a reader must not break: the items it counts are read from the server's stored items, so each
 * line says what was actually written.
 *
 * @packageDocumentation
 */

import { ListTable } from "@inventory/ui/ListTable.component"

import { pastImportColumnList, pastImportRows } from "./PastImports.atoms.ts"
import { pastImportsCaption } from "./PastImports.data.ts"

/** What the imports list takes: how many older imports it does not list. */
export type PastImportsProps = { readonly older: number }

/** The Activity page's "Imports" list: every confirmed import, each a link back to its result. */
export function PastImports({ older }: PastImportsProps) {
  return (
    <>
      <ListTable
        key="imports"
        caption={pastImportsCaption}
        searchLabel="Search imports"
        columns={pastImportColumnList}
        rows={pastImportRows}
        rowKey={(entry) => entry.id}
        empty="No import has been confirmed yet. Each one confirmed appears here, with a link to its result."
      />
      {older === 0 ? null : (
        <p className="px-4 py-2 text-sm text-muted-foreground sm:px-9">
          {older} older {older === 1 ? "import is" : "imports are"} not listed.
        </p>
      )}
    </>
  )
}
