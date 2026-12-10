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
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MatchRow } from "@inventory/catalog-contract/Import/values/MatchRow.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { fieldLabels, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { HeldTable } from "@inventory/data-table/HeldTable.component"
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
import { notImportedColumn } from "../Import/ImportWords.rules.ts"
import { followMatchReviewOf, importReviewOf } from "../Import/Imports.atoms.ts"
import { useColumnMatch } from "./ColumnMatch.hook.ts"
import { modelColumnMapping } from "./ColumnMatch.rules.ts"
import { matchBindingOf, matchRowOf, matchRowsOf } from "./MatchTable.atoms.ts"
import { MatchTableContext } from "./MatchTable.component.tsx"

const sameMatchRows = S.toEquivalence(S.Array(MatchRow))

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
  const { view, table } = props
  const { head, open, matching, match } = useColumnMatch({ id: view.id, table })
  const review = importReviewOf(view.id)
  const projected = AsyncResult.value(useAtomValue(review))
  const registry = useAtomValue(registryOf)
  useAtomMount(followMatchReviewOf(view.id))
  const mapping = open.pipe(
    O.flatMap((state) => modelColumnMapping({ state, head, table })),
    O.match({ onNone: () => view.mapping, onSome: identity })
  )
  const matchingReview = O.filter(projected, (read) =>
    O.exists(A.last(read.columnsAt), ({ matching }) => O.exists(open, (current) => matching === current.matching))
  )
  const unused = O.match(matchingReview, {
    onNone: () => (O.isNone(open) ? view.unusedColumns : []),
    onSome: (read) => read.unusedColumns
  })
  const rowCount = O.match(matchingReview, { onNone: () => view.progress.rows, onSome: (read) => read.progress.rows })

  const rows = A.map(mapping, (entry) => matchRowOf({ entry, table }))
  const rowsAtom = matchRowsOf(view.id)
  if (!sameMatchRows(registry.get(rowsAtom), rows)) registry.set(rowsAtom, rows)
  const binding = matchBindingOf(view.id)

  const matched = A.filter(mapping, (entry) => O.isSome(matchedColumn(entry))).length
  const missing = A.map(
    A.filter(mapping, (entry) => O.isNone(matchedColumn(entry)) && A.contains(requiredFields, entry.field)),
    (entry) => fieldLabels[entry.field]
  )
  // Not one column found by its heading or chosen: most likely another kind of file than the one this screen takes.
  const wrongFile = matched === 0 && A.isReadonlyArrayNonEmpty(mapping)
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
            disabled={O.isNone(open) || matching || A.isReadonlyArrayNonEmpty(missing)}
            onClick={() => navigate(importAddress(view.id, "review"), { replace: false })}
          >
            Review {rowCount} rows
          </Button>
        </PageHeaderActions>
      </PageHeader>
      {A.match(missing, {
        onEmpty: () => null,
        onNonEmpty: (missing) => {
          const names =
            missing.length === 1
              ? A.headNonEmpty(missing)
              : `${A.join(A.take(missing, missing.length - 1), ", ")} and ${A.lastNonEmpty(missing)}`
          return (
            <p role="status" className="px-4 pb-2 text-sm text-destructive sm:px-9">
              {wrongFile
                ? `None of the columns of ${view.fileName} matches a field of an item: is this the right file? Match ${names} to review it.`
                : `Match ${names} to a column to review: ${missing.length === 1 ? "it is" : "they are"} required.`}
            </p>
          )
        }
      })}
      {A.isReadonlyArrayEmpty(unused) ? null : (
        <p className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">
          {A.join(A.map(unused, notImportedColumn), " · ")}
        </p>
      )}
      <MatchTableContext.Provider
        value={O.some({ table, disabled: !props.canImport || O.isNone(open) || matching, onMatch: match })}
      >
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
          {Result.match(binding, {
            onFailure: () => <p role="alert">The match table could not be drawn. Reload the page.</p>,
            onSuccess: (bound) => (
              <HeldTable
                key={bound.id}
                binding={bound}
                failed={<p role="alert">The column matches could not be shown. Reload the page.</p>}
              />
            )
          })}
        </div>
      </MatchTableContext.Provider>
    </div>
  )
}
