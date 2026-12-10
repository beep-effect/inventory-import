/**
 * The derived table and its harness controls, drawn from the active binding via the package's `HeldTable`.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
import { theirValue } from "@inventory/data-table/CellEditor.rules"
import { harnessWords } from "@inventory/data-table/EditWords.data"
import { HeldTable } from "@inventory/data-table/HeldTable.component"
import type { HeldTableBinding } from "@inventory/data-table/HeldTable.rules"
import { countSentence } from "@inventory/data-table/QueryWords.rules"
import { PageHeaderLine } from "@inventory/ui/PageHeader.component"
import { Button } from "@inventory/ui/components/button"

import { HarnessRole, harnessRole, itemsMeddle } from "./DataTable.atoms.ts"

interface DataTableResultProps<Row> {
  readonly binding: HeldTableBinding<Row>
  readonly failed: React.ReactNode
  readonly after?: React.ReactNode
}

/**
 * The binding's loading, refused and ready table states, drawn by the package's `HeldTable`.
 *
 * @category components
 */
export const DataTableResult = <Row,>(props: DataTableResultProps<Row>) => <HeldTable {...props} />

/** What the harness's hands take: the editing kit of the table they meddle with. */
interface DataTableResultHarnessProps<Row> {
  readonly kit: Atom.Atom<CellEditKit<Row>>
}

/**
 * The harness's hands on editing: who it plays, and a save or a removal by someone else on the cell the last editor
 * opened on, to reach a conflict, a refused undo and a gone item. Pressing one keeps focus where it is, so an editor
 * left open stays open.
 *
 * @category components
 */
export const DataTableResultHarness = <Row,>(props: DataTableResultHarnessProps<Row>) => {
  const role = useAtomValue(harnessRole)
  const setRole = useAtomSet(harnessRole)
  const kit = useAtomValue(props.kit)
  const lastCell = useAtomValue(kit.lastCell)
  const meddle = AsyncResult.value(useAtomValue(itemsMeddle))
  const theirs = O.flatMap(lastCell, (cell) =>
    O.flatMap(O.all({ stored: kit.storedOf(cell), column: kit.columnOf(cell.property) }), ({ stored, column }) =>
      O.map(theirValue(stored, column.property.definition.options), (after) => ({ cell, after }))
    )
  )
  const keepFocus = (event: React.MouseEvent) => event.preventDefault()
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={harnessWords.role}>
        {A.map(HarnessRole.literals, (option) => (
          <Button
            key={option}
            aria-pressed={role === option}
            variant="ghost"
            size="sm"
            onMouseDown={keepFocus}
            onClick={() => setRole(option)}
          >
            {HarnessRole.match(option, { Editor: () => harnessWords.editor, Viewer: () => harnessWords.viewer })}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={harnessWords.meddle}>
        <Button
          variant="ghost"
          size="sm"
          disabled={O.isNone(theirs) || O.isNone(meddle)}
          onMouseDown={keepFocus}
          onClick={() =>
            O.map(O.all({ theirs, meddle }), ({ theirs: { cell, after }, meddle: hands }) =>
              Effect.runFork(
                hands
                  .saveAsSomeoneElse(cell, after)
                  .pipe(Effect.ignore({ log: "Debug", message: "The harness's save as someone else was refused" }))
              )
            )
          }
        >
          {harnessWords.saveAsSomeoneElse}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={O.isNone(lastCell) || O.isNone(meddle)}
          onMouseDown={keepFocus}
          onClick={() =>
            O.map(O.all({ cell: lastCell, meddle }), ({ cell, meddle: hands }) =>
              Effect.runFork(
                hands
                  .remove(cell.row)
                  .pipe(Effect.ignore({ log: "Debug", message: "The harness's removal was refused: the item is gone" }))
              )
            )
          }
        >
          {harnessWords.remove}
        </Button>
      </div>
    </>
  )
}

interface DataTableResultCountProps<Row> {
  readonly binding: HeldTableBinding<Row>
  readonly failed: string
}

/**
 * The row count of the current tab, shown under the screen title.
 *
 * @category components
 */
export const DataTableResultCount = <Row,>(props: DataTableResultCountProps<Row>) =>
  AsyncResult.match(useAtomValue(props.binding.shown), {
    onInitial: () => <PageHeaderLine loading />,
    onFailure: () => <PageHeaderLine>{props.failed}</PageHeaderLine>,
    onSuccess: ({ value }) => <PageHeaderLine>{countSentence(value, props.binding.words.noun)}</PageHeaderLine>
  })
