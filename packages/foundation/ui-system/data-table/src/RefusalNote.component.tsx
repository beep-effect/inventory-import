/**
 * A refused query's reasons beside the table, each in words. Today's table has no such note (the server refuses before
 * the table draws); the experiment keeps it, so a query its interpreter refuses is never shown as rows.
 *
 * @packageDocumentation
 */

import type { NonEmptyReadonlyArray } from "effect/Array"
import * as A from "effect/Array"

import type { Refusal } from "@beep/table-schema/QueryRefused"

import type { Metadata } from "./Metadata.rules.ts"
import { queryWords } from "./QueryWords.data.ts"
import type { NamedColumn, SelectorLabel } from "./QueryWords.rules.ts"
import { refusalSentence, selectorLabel } from "./QueryWords.rules.ts"

/**
 * What {@link RefusalNote} takes: the reasons, and the table that names their columns.
 *
 * @category models
 */
export interface RefusalNoteProps {
  readonly reasons: NonEmptyReadonlyArray<Refusal>
  readonly table: {
    readonly metadata: Pick<Metadata<never>, "objectType">
    readonly columns: ReadonlyArray<NamedColumn>
  }
}

/**
 * A refused query's reasons, each in words, read out as they appear.
 *
 * @category constructors
 */
export const RefusalNote = (props: RefusalNoteProps) => {
  const labelOf: (selector: Parameters<ReturnType<typeof selectorLabel>>[0]) => SelectorLabel = selectorLabel(
    props.table
  )
  return (
    <div role="alert" className="flex flex-col gap-1 text-sm text-destructive">
      <p>{queryWords.refused}</p>
      <ul className="flex list-disc flex-col gap-1 ps-5">
        {A.map(props.reasons, (reason, index) => (
          <li key={index}>{refusalSentence(reason, labelOf)}</li>
        ))}
      </ul>
    </div>
  )
}
