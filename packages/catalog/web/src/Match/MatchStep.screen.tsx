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
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ColumnMatch, matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { fieldLabels, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { NotSet } from "@inventory/ui/NotSet.component"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Button } from "@inventory/ui/components/button"
import type { RecordColumn } from "@inventory/ui/components/data-table/data-table-records"
import { RecordsTable } from "@inventory/ui/components/data-table/data-table-records"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"
import { toast } from "@inventory/ui/components/toast"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { notImportedColumn } from "../Import/ImportWords.rules.ts"
import { followMatchReviewOf, importReviewOf } from "../Import/Imports.atoms.ts"
import { useColumnMatch } from "./ColumnMatch.hook.ts"
import { modelColumnMapping } from "./ColumnMatch.rules.ts"
import { howWords } from "./MatchStep.data.ts"

type Row = { readonly match: ColumnMatch }

/** The choice that leaves a field without a column: a select cannot be picked back to no value from its list. */
const noColumn = "none"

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

  const rows: ReadonlyArray<Row> = A.map(mapping, (entry) => ({ match: entry }))
  const columns: ReadonlyArray<RecordColumn<Row>> = [
    {
      id: "field",
      label: "Field",
      width: 220,
      cell: ({ match: entry }) => (
        <span className="inline-flex items-center gap-2">
          {fieldLabels[entry.field]}
          {A.contains(requiredFields, entry.field) ? <StatusPill tone="Outline">Required</StatusPill> : null}
        </span>
      )
    },
    {
      id: "column",
      label: "File column",
      width: 270,
      cell: ({ match: entry }) => (
        <Select
          value={O.match(matchedColumn(entry), { onNone: () => noColumn, onSome: (column) => `${column.index}` })}
          disabled={!props.canImport || O.isNone(open) || matching}
          // The choices as data, so the trigger shows the matched column before the list first opens.
          items={[
            { value: noColumn, label: "None" },
            ...A.map(table.columns, (column) => ({
              value: `${column.index}`,
              label: `${column.letter}: ${column.label}`
            }))
          ]}
          onValueChange={(selected) => {
            const chosen = O.filter(O.fromNullOr(selected), (value) => value !== noColumn)
            if (O.isNone(chosen)) return match({ field: entry.field, column: O.none() })
            const column = A.findFirst(table.columns, (candidate) => String(candidate.index) === chosen.value)
            O.match(column, {
              onNone: () => toast.error("Choose a column displayed in the list."),
              onSome: (found) => match({ field: entry.field, column: O.some(found.index) })
            })
          }}
        >
          <SelectTrigger size="sm" aria-label={`File column for ${fieldLabels[entry.field]}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={noColumn}>None</SelectItem>
            {A.map(table.columns, (column) => (
              <SelectItem key={column.index} value={`${column.index}`}>
                {column.letter}: {column.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    },
    {
      id: "how",
      label: "Matched",
      width: 190,
      cell: ({ match: entry }) =>
        ColumnMatch.match(entry, {
          Heading: () => howWords.Heading,
          Person: () => howWords.Person,
          None: () => howWords.None
        })
    },
    {
      id: "examples",
      label: "Examples",
      cell: ({ match: entry }) => {
        const examples = O.match(matchedColumn(entry), { onNone: () => [], onSome: (column) => column.examples })
        return A.isReadonlyArrayEmpty(examples) ? <NotSet /> : A.join(examples, " · ")
      }
    }
  ]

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
      <RecordsTable
        caption={`Fields of an item and the columns of ${view.fileName}`}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.match.field}
        empty="This file has no columns."
      />
    </div>
  )
}
