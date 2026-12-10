/**
 * This step lets the person choose which file column fills each item field and shows examples.
 * Keep Review unavailable while any required field lacks a column.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MatchRow } from "@inventory/catalog-contract/Import/values/MatchRow.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { fieldLabels, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { registryOf } from "@inventory/client/Api.atoms"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { followMatchReviewOf, importReviewOf } from "../Import/Imports.atoms.ts"
import { useColumnMatch } from "./ColumnMatch.hook.ts"
import { modelColumnMapping } from "./ColumnMatch.rules.ts"
import { matchControls } from "./MatchControls.atoms.ts"
import { matchBindingOf, matchRowOf, matchRowsOf } from "./MatchTable.atoms.ts"
import { MatchTable, MatchTableNotices } from "./MatchTable.component.tsx"

const sameMatchRows = S.toEquivalence(S.Array(MatchRow))

const deriveMatchStep = (input: {
  readonly view: ImportView
  readonly table: StagedTable
  readonly canImport: boolean
  readonly head: ReturnType<typeof useColumnMatch>["head"]
  readonly open: ReturnType<typeof useColumnMatch>["open"]
  readonly matching: boolean
  readonly projected: O.Option<{
    readonly columnsAt: ReadonlyArray<{ readonly matching: number }>
    readonly unusedColumns: ImportView["unusedColumns"]
    readonly progress: { readonly rows: number }
  }>
}) => {
  const { view, table, canImport, head, open, matching, projected } = input
  const mapping = open.pipe(
    O.flatMap((state) => modelColumnMapping({ state, head, table })),
    O.match({ onNone: () => view.mapping, onSome: identity })
  )
  const matchingReview = O.filter(projected, (read) =>
    O.exists(A.last(read.columnsAt), ({ matching: at }) => O.exists(open, (current) => at === current.matching))
  )
  const unused = O.match(matchingReview, {
    onNone: () => (O.isNone(open) ? view.unusedColumns : []),
    onSome: (read) => read.unusedColumns
  })
  const rowCount = O.match(matchingReview, { onNone: () => view.progress.rows, onSome: (read) => read.progress.rows })
  const rows = A.map(mapping, (entry) => matchRowOf({ entry, table }))
  const matched = A.filter(mapping, (entry) => O.isSome(matchedColumn(entry))).length
  const missing = A.map(
    A.filter(mapping, (entry) => O.isNone(matchedColumn(entry)) && A.contains(requiredFields, entry.field)),
    (entry) => fieldLabels[entry.field]
  )
  // Not one column found by its heading or chosen: most likely another kind of file than the one this screen takes.
  const wrongFile = matched === 0 && A.isReadonlyArrayNonEmpty(mapping)
  const controlsDisabled = !canImport || O.isNone(open) || matching
  const reviewDisabled = O.isNone(open) || matching || A.isReadonlyArrayNonEmpty(missing)
  return { mapping, unused, rowCount, rows, matched, missing, wrongFile, controlsDisabled, reviewDisabled }
}

/**
 * The file and import to draw, and whether the person may change their matches.
 *
 * @category models
 */
export type MatchStepProps = {
  readonly view: ImportView
  readonly table: StagedTable
  readonly canImport: boolean
}

/**
 * Which file column fills which field, with three examples of each. The person changes a match with the select. The
 * review waits until every required field has a column: the button is off and the line under the title names the
 * fields left. A file none of whose columns matches a field is said to be likely the wrong file, with the way back.
 *
 * @category constructors
 */
export function MatchStep(props: MatchStepProps) {
  const { view, table, canImport } = props
  const { head, open, matching, match } = useColumnMatch({ id: view.id, table })
  const projected = AsyncResult.value(useAtomValue(importReviewOf(view.id)))
  const registry = useAtomValue(registryOf)
  useAtomMount(followMatchReviewOf(view.id))
  const { mapping, unused, rowCount, rows, matched, missing, wrongFile, controlsDisabled, reviewDisabled } =
    deriveMatchStep({ view, table, canImport, head, open, matching, projected })

  const rowsAtom = matchRowsOf(view.id)
  if (!sameMatchRows(registry.get(rowsAtom), rows)) registry.set(rowsAtom, rows)
  registry.set(matchControls, O.some({ table, disabled: controlsDisabled, onMatch: match }))
  const binding = matchBindingOf(view.id)

  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Match columns</PageHeaderTitle>
          <PageHeaderLine>{`${view.fileName} · ${matched} of ${mapping.length} fields matched`}</PageHeaderLine>
        </PageHeaderContent>
        <PageHeaderActions>
          {wrongFile ? (
            <Button variant="outline" onClick={() => navigate(importAddress(view.id, "upload"), { replace: false })}>
              Choose another file
            </Button>
          ) : null}
          <Button
            variant={wrongFile ? "outline" : "default"}
            disabled={reviewDisabled}
            onClick={() => navigate(importAddress(view.id, "review"), { replace: false })}
          >
            Review {rowCount} rows
          </Button>
        </PageHeaderActions>
      </PageHeader>
      <MatchTableNotices missing={missing} unused={unused} fileName={view.fileName} wrongFile={wrongFile} />
      <MatchTable binding={binding} />
    </div>
  )
}
