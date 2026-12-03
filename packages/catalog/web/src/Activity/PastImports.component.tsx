/**
 * The Activity page's "Imports" list: every confirmed import, even one that changed nothing, each a link back to its
 * result. The one thing a reader must not break: the items it counts are read from the server's stored items, so each
 * line says what was actually written.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { sayError } from "@inventory/client/SayError.rules"
import { ListTable } from "@inventory/ui/ListTable.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { resultOf } from "../Catalog/Drawn.rules.ts"
import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { pastImports } from "../Import/Imports.atoms.ts"
import { pastImportColumnList, pastImportRows, pastImportShortColumnList } from "./PastImports.atoms.ts"
import { pastImportsCaption } from "./PastImports.data.ts"

const importVerb = (older: number) => (older === 1 ? "import is" : "imports are")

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
          {older} older {importVerb(older)} not listed.
        </p>
      )}
    </>
  )
}

/**
 * The files imported before, last confirmed first, each a link to its result: what it imported, what it left out,
 * the take-back. Shown once there is one; a failure to list them says so instead of looking like none.
 */
export function PastImportsShort() {
  const pastRead = useAtomValue(pastImports)
  const past = resultOf(pastRead)
  const askPastAgain = useAtomRefresh(pastImports)
  if (O.isSome(past.error)) {
    return (
      <div className="px-4 pt-6 sm:px-9">
        <Alert>
          <AlertTitle>Past imports could not be listed</AlertTitle>
          <AlertDescription>
            <p>
              They are safe.{" "}
              {O.match(past.error, {
                onNone: () => "Past imports could not be listed.",
                onSome: (error) => sayError(error, { fields: {} }).sentence
              })}
            </p>
            <Button variant="outline" size="sm" onClick={askPastAgain}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  }
  const listed = O.match(
    O.map(past.data, (data) => data.imports),
    { onNone: A.empty, onSome: (imports) => imports }
  )
  if (A.isReadonlyArrayEmpty(listed)) return null
  const older = O.map(past.data, (data) => data.older)
  return (
    <section aria-labelledby="past-imports" className="flex flex-col pt-6">
      <h2 id="past-imports" className="px-4 pb-2 text-sm font-medium sm:px-9">
        Imported before
      </h2>
      <ListTable
        caption="Files imported before"
        searchLabel="Search past imports"
        columns={pastImportShortColumnList}
        rows={pastImportRows}
        rowKey={(entry) => entry.id}
        empty="No file has been imported yet."
        maxWidth={672}
      />
      {O.match(older, {
        onNone: () => null,
        onSome: (older) =>
          older === 0 ? null : (
            <p className="px-4 text-sm text-muted-foreground sm:px-9">
              {wholeNumber.format(older)} older {importVerb(older)} listed under Activity, Imports.
            </p>
          )
      })}
    </section>
  )
}
