/**
 * Match the columns held on this device. Only the shell can record a choice or leave this step.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type * as React from "react"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { MatchRow } from "@inventory/catalog-contract/Import/values/MatchRow.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { fieldLabels, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { registryOf } from "@inventory/client/Api.atoms"
import { readerWording } from "@inventory/client/Reader.atoms"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { Button } from "@inventory/ui/components/button"

import { sheetRead } from "../Import/ImportWords.rules.ts"
import { matchControls } from "./MatchControls.atoms.ts"
import { matchBindingOf, matchRowOf, matchRowsOf } from "./MatchTable.atoms.ts"
import { MatchTable, MatchTableNotices } from "./MatchTable.component.tsx"

const sameRows = S.toEquivalence(S.Array(MatchRow))

/**
 * Only committed choices count toward continuing to Review.
 *
 * @category models
 */
export interface OfflineMatchProps {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly revision: number
  readonly history: React.ReactNode
  readonly busy: boolean
  readonly editable: boolean
  readonly choose: (choice: MappingChoice) => void
  readonly onContinue: () => void
}

/**
 * Use the same column picker and examples as a shared import.
 *
 * @category constructors
 */
export function OfflineMatch(props: OfflineMatchProps) {
  const { table, choices } = props
  const registry = useAtomValue(registryOf)
  const words = useAtomValue(readerWording)
  const mapping = matchColumns({ table, choices })
  const rows = A.map(mapping, (entry) => matchRowOf({ entry, table }))
  const missing = A.map(
    A.filter(rows, (row) => O.isNone(row.columnIndex) && A.contains(requiredFields, row.field)),
    (row) => fieldLabels[row.field]
  )
  const matched = A.filter(rows, (row) => O.isSome(row.columnIndex)).length
  const atom = matchRowsOf("offline")
  if (!sameRows(registry.get(atom), rows)) registry.set(atom, rows)
  registry.set(
    matchControls,
    O.some({
      table,
      disabled: props.busy || !props.editable,
      onMatch: ({ field, column }) =>
        props.choose(MappingChoice.make({ field, column, by: "Person", at: props.revision + 1 }))
    })
  )
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Match columns</PageHeaderTitle>
          <PageHeaderLine>
            {A.join(
              [
                table.fileName,
                ...O.toArray(sheetRead({ words, table })),
                `${matched} of ${mapping.length} fields matched`
              ],
              " · "
            )}
          </PageHeaderLine>
        </PageHeaderContent>
        <PageHeaderActions>
          {props.history}
          <Button
            disabled={props.busy || !props.editable || A.isReadonlyArrayNonEmpty(missing)}
            onClick={props.onContinue}
          >
            Continue to Review
          </Button>
        </PageHeaderActions>
      </PageHeader>
      <MatchTableNotices missing={missing} unused={[]} fileName={table.fileName} wrongFile={matched === 0} />
      <MatchTable binding={matchBindingOf("offline")} />
    </div>
  )
}
