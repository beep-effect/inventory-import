/**
 * The line under the toolbar while a table edits: what this visit's last save, undo or explanation did, with Undo
 * where the newest saved edit may be undone.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { Button } from "@inventory/ui/components/button"

import type { CellEditKit } from "./CellEdit.atoms.ts"
import { logWords } from "./EditWords.data.ts"

/**
 * What {@link EditLineBar} takes: the table's editing.
 *
 * @category models
 */
export interface EditLineBarProps<Row> {
  readonly kit: CellEditKit<Row>
}

/**
 * The line under the toolbar: what this visit's last save, undo or explanation did, naming the record, with Undo where
 * the newest saved edit may be undone. Not drawn, and taking no height, until the first.
 *
 * @category constructors
 */
export const EditLineBar = <Row,>(props: EditLineBarProps<Row>) =>
  O.match(useAtomValue(props.kit.line), {
    onNone: () => null,
    onSome: (line) => (
      <p role="status" className="flex min-h-6 flex-wrap items-center gap-x-1 px-1 text-sm">
        <span>{line.lead}</span>
        {line.undo ? (
          <>
            <span aria-hidden>·</span>
            <Button variant="ghost" size="xs" onClick={props.kit.undo}>
              {logWords.undo}
            </Button>
          </>
        ) : null}
        {A.map(line.after, (sentence) => (
          <span key={sentence} className="text-muted-foreground">
            {sentence}
          </span>
        ))}
      </p>
    )
  })
