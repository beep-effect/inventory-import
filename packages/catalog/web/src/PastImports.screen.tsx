/**
 * This list links to the result of every confirmed import, even one that changed nothing.
 * Read item counts from the server's stored items so each line reflects what was actually written.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { answerOf, registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { whenShort } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import { ListTable } from "@inventory/ui/ListTable.component"
import type { Tone } from "@inventory/ui/StatusPill.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"

import { pastImports } from "./Imports.atoms.ts"
import { when } from "./internal/format.tsx"
import { importAddress } from "./internal/route.ts"

const statusWords: Readonly<Record<PastImport["status"], { readonly words: string; readonly tone: Tone }>> = {
  imported: { words: "Imported", tone: "success" },
  takenBack: { words: "Taken back", tone: "neutral" },
  // Confirmed once, then opened again to finish the rows it left out.
  open: { words: "Opened again", tone: "warning" }
}

const whole = new Intl.NumberFormat("en-US")

/** The file's name, linking to the import's result: what it imported, the rows it left out, the take-back. */
const fileColumn: ListColumn<PastImport> = {
  width: O.none(),
  id: "file",
  label: "File",
  value: O.some((past) => past.fileName),
  cell: O.some((past) => (
    <a className="underline underline-offset-4" href={importAddress(past.id, "result")}>
      {past.fileName}
    </a>
  )),
  title: O.some((past) => `Open the result of ${past.fileName}`)
}

const statusColumn: ListColumn<PastImport> = {
  title: O.none(),
  id: "status",
  label: "Status",
  width: O.some(128),
  value: O.some((past) => statusWords[past.status].words),
  cell: O.some((past) => (
    <StatusPill tone={statusWords[past.status].tone}>{statusWords[past.status].words}</StatusPill>
  )),
  facet: true
}

const itemsColumn: ListColumn<PastImport> = {
  id: "items",
  label: "Items",
  width: O.some(88),
  align: "right",
  value: O.some((past) => past.items),
  cell: O.some((past) => whole.format(past.items)),
  title: O.some((past) => `${whole.format(past.items)} items in the system came from this file`),
  searchable: false
}

const notImportedColumn: ListColumn<PastImport> = {
  title: O.none(),
  id: "notImported",
  label: "Not imported",
  width: O.some(116),
  align: "right",
  value: O.some((past) => past.notImported),
  cell: O.some((past) => whole.format(past.notImported)),
  searchable: false
}

const rowsColumn: ListColumn<PastImport> = {
  title: O.none(),
  id: "rows",
  label: "Rows",
  width: O.some(80),
  align: "right",
  value: O.some((past) => past.rowCount),
  cell: O.some((past) => whole.format(past.rowCount)),
  searchable: false
}

const byColumn: ListColumn<PastImport> = {
  title: O.none(),
  cell: O.none(),
  id: "by",
  label: "Confirmed by",
  width: O.some(160),
  value: O.some((past) => past.confirmedByName),
  facet: true
}

function ConfirmedDate({ at }: { readonly at: DateTime.Utc }) {
  const registry = useAtomValue(registryOf)
  return whenShort(at, apiNow(registry))
}

const whenColumn: ListColumn<PastImport> = {
  id: "when",
  label: "When",
  width: O.some(132),
  value: O.some((past) => DateTime.formatIso(past.confirmedAt)),
  cell: O.some((past) => <ConfirmedDate at={past.confirmedAt} />),
  title: O.some((past) => when(past.confirmedAt)),
  searchable: false
}

/** Every column, for Activity's full width. */
export const pastImportColumns: ReadonlyArray<ListColumn<PastImport>> = [
  fileColumn,
  statusColumn,
  itemsColumn,
  notImportedColumn,
  rowsColumn,
  byColumn,
  whenColumn
]

/** The few that fit the first screen's narrow column. */
export const pastImportColumnsShort: ReadonlyArray<ListColumn<PastImport>> = [
  fileColumn,
  statusColumn,
  itemsColumn,
  whenColumn
]

/** What the imports list is, for its caption and its skeleton. */
export const pastImportsCaption = "Imports that were confirmed"

const pastImportsAnswer = answerOf(pastImports)
/** The confirmed imports as a list follows them: empty until they have been read. */
export const pastImportRows = Atom.map(pastImportsAnswer, (answer) =>
  O.match(
    O.map(answer, (answer) => answer.imports),
    { onNone: A.empty, onSome: (imports) => imports }
  )
)
const pastImportColumnsAtom = Atom.make(pastImportColumns)
/** The few columns that fit the first screen, as its list follows them. */
export const pastImportColumnsShortAtom = Atom.make(pastImportColumnsShort)

/** The Activity page's "Imports" list: every confirmed import, each a link back to its result. */
export function PastImportsList(props: { readonly older: number }) {
  const { older } = props
  return (
    <>
      <ListTable
        key="imports"
        caption={pastImportsCaption}
        searchLabel="Search imports"
        columns={pastImportColumnsAtom}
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
