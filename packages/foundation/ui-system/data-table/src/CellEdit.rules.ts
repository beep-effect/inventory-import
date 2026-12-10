/**
 * One cell's editing, as a machine: reading, editing a draft, saving, refused, or met by someone else's save. The atoms
 * read the draft before they send a confirm (a reader is a function, not data), so a step reads only schemas, and the
 * work a step asks for (send a save, move focus, log a saved edit) comes back beside the next state.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { CellAt, CellEdit, EditValue, SavedEdit } from "@beep/table-schema/Edit"

import { initial } from "./CellEdit.data.ts"
import { DraftReading } from "./values/DraftReading.value.ts"
import { Intent } from "./values/Intent.value.ts"
import { Leave } from "./values/Leave.value.ts"
import { Message } from "./values/Message.value.ts"
import { Refusal } from "./values/Refusal.value.ts"
import { SaveAnswer } from "./values/SaveAnswer.value.ts"
import { State } from "./values/State.value.ts"

// -----------------------------------------------------------------------------
// The machine
// -----------------------------------------------------------------------------

/**
 * One step's result: the next state and the work it asks for.
 *
 * @category models
 */
export interface Step {
  readonly state: State
  readonly intents: ReadonlyArray<Intent>
}

const sameValue = S.toEquivalence(EditValue)

const unchanged = (state: State): Step => ({ state, intents: [] })

const reading: Step = { state: initial, intents: [] }

// A refusal that typing again can fix and Enter can send again.
const retries = (refusal: Refusal): boolean => Refusal.is.Invalid(refusal) || Refusal.is.Unavailable(refusal)

// Confirmed in Editing: a draft that does not read stays open with its problem and does not move; the opened value
// closes the editor with nothing sent; any other value is sent at the opened revision, and focus moves as the person
// left, in the same step.
const confirmIn: {
  (editing: State.Editing, reading_: DraftReading, leave: Leave): (cell: CellAt) => Step
  (cell: CellAt, editing: State.Editing, reading_: DraftReading, leave: Leave): Step
} = dual(4, (cell: CellAt, editing: State.Editing, reading_: DraftReading, leave: Leave): Step =>
  DraftReading.match(reading_, {
    Unread: ({ problem }) => ({ state: { ...editing, problem: O.some(problem) }, intents: [] }),
    Read: ({ value }) => {
      if (sameValue(value, editing.before)) return { state: initial, intents: [Intent.cases.Move.make({ leave })] }
      const edit = CellEdit.make({
        row: cell.row,
        property: cell.property,
        before: editing.before,
        after: value,
        revision: editing.revision
      })
      return {
        state: State.cases.Saving.make({ draft: editing.draft, edit }),
        intents: [Intent.cases.Save.make({ edit }), Intent.cases.Move.make({ leave })]
      }
    }
  })
)

// The editor a refused save reopens on: the edit's before and revision, the problem cleared.
const reopened: {
  (draft: string): (refused: State.Refused) => State.Editing
  (refused: State.Refused, draft: string): State.Editing
} = dual(2, (refused: State.Refused, draft: string): State.Editing =>
  State.cases.Editing.make({ draft, problem: O.none(), before: refused.edit.before, revision: refused.edit.revision })
)

const stepOf: {
  (state: State, message: Message): (cell: CellAt) => Step
  (cell: CellAt, state: State, message: Message): Step
} = dual(3, (cell: CellAt, state: State, message: Message): Step =>
  State.match(state, {
    Reading: () =>
      Message.guards.Opened(message)
        ? {
            state: State.cases.Editing.make({
              draft: message.text,
              problem: O.none(),
              before: message.before,
              revision: message.revision
            }),
            intents: []
          }
        : unchanged(state),
    Editing: (editing) =>
      Message.match(message, {
        Opened: () => unchanged(state),
        Typed: ({ text }) => ({ state: { ...editing, draft: text, problem: O.none() }, intents: [] }),
        Confirmed: ({ reading: read, leave }) => confirmIn(cell, editing, read, leave),
        Abandoned: () => reading,
        Answered: () => unchanged(state),
        KeptMine: () => unchanged(state),
        TookStored: () => unchanged(state)
      }),
    Saving: (saving) =>
      Message.guards.Answered(message)
        ? SaveAnswer.match(message.answer, {
            Saved: ({ saved }) => ({
              state: initial,
              intents: [Intent.cases.Log.make({ saved: SavedEdit.make(Struct.assign(saving.edit, { saved })) })]
            }),
            Refused: ({ refusal, problem }) => ({
              state: State.cases.Refused.make({ draft: saving.draft, edit: saving.edit, refusal, problem }),
              intents: []
            }),
            // Someone else wrote the very value sent: nothing is left to choose, and this save wrote nothing.
            ChangedMeanwhile: ({ stored, revision }) =>
              sameValue(stored, saving.edit.after)
                ? reading
                : {
                    state: State.cases.Conflicted.make({ draft: saving.draft, edit: saving.edit, stored, revision }),
                    intents: []
                  }
          })
        : unchanged(state),
    Refused: (refused) =>
      Message.match(message, {
        Opened: () => unchanged(state),
        Typed: ({ text }) =>
          retries(refused.refusal) ? { state: reopened(refused, text), intents: [] } : unchanged(state),
        Confirmed: ({ reading: read, leave }) =>
          retries(refused.refusal) && !Leave.is.Away(leave)
            ? confirmIn(cell, reopened(refused, refused.draft), read, leave)
            : unchanged(state),
        Abandoned: () => reading,
        Answered: () => unchanged(state),
        KeptMine: () => unchanged(state),
        TookStored: () => unchanged(state)
      }),
    Conflicted: (conflicted) =>
      Message.match(message, {
        Opened: () => unchanged(state),
        Typed: () => unchanged(state),
        Confirmed: () => unchanged(state),
        Abandoned: () => reading,
        Answered: () => unchanged(state),
        // The value they chose to replace is the before, so the undo of this save puts the other person's back. When
        // the stored value is already theirs, nothing is left to send.
        KeptMine: () => {
          if (sameValue(conflicted.stored, conflicted.edit.after)) return reading
          const edit = CellEdit.make({
            row: cell.row,
            property: cell.property,
            before: conflicted.stored,
            after: conflicted.edit.after,
            revision: conflicted.revision
          })
          return {
            state: State.cases.Saving.make({ draft: conflicted.draft, edit }),
            intents: [Intent.cases.Save.make({ edit })]
          }
        },
        TookStored: () => reading
      })
  })
)

/**
 * One step of a cell's editing: the next state and the work it asks for. Pure.
 *
 * **Details**
 *
 * - Reading: only Opened acts, opening on the cell's value, its text and the row's revision. A second Enter on a cell
 *   that is saving neither reopens it nor loses its save.
 * - Editing: Typed changes the draft and clears the problem. Confirmed with a draft that does not read stays open
 *   with the problem and does not move (Tab with a wrong value does not leave the cell); with the opened value it
 *   closes and moves; with any other value it sends a save at the opened revision and moves, in the same step.
 *   Abandoned closes.
 * - Saving: only Answered acts. Saved logs the stored edit; a refusal keeps the draft; ChangedMeanwhile keeps the
 *   person's value beside the stored one, unless the stored one is the very value sent. No answer moves focus: Tab
 *   moves focus when the person presses it, not when the source replies.
 * - Refused: for Invalid and Unavailable, typing reopens the editor on the edit's before and revision, and a confirm
 *   (by a key, never by focus leaving) acts as in Editing; for NotAllowed and Gone, typing and confirming do nothing.
 *   Abandoned closes.
 * - Conflicted: KeptMine sends the person's value with the stored value as its before, at the stored revision (and
 *   closes with nothing sent when the stored value is already theirs); TookStored and Abandoned close.
 *
 * Focus leaving the editor (`Away`) confirms only in Editing, so a blur that follows Escape arrives in Reading and does
 * nothing.
 *
 * @category combinators
 */
export const update: {
  /**
   * Data-last: the cell and the message first, for a pipe from the state.
   *
   * **Example** (Opening a cell starts its editing)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { CellAt, EditValue, RecordKey } from "@beep/table-schema/Edit"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { initial } from "@inventory/data-table/CellEdit.data"
   * import { update } from "@inventory/data-table/CellEdit.rules"
   * import { Message } from "@inventory/data-table/values/Message.value"
   *
   * const cell = CellAt.make({ row: RecordKey.make("A-1"), property: PropertyApiName.make("quantity") })
   * const opened = Message.cases.Opened.make({ before: EditValue.cases.Integer.make({ value: 8 }), text: "8", revision: 1 })
   * pipe(initial, update(cell, opened)).state._tag // => "Editing"
   * ```
   */
  (cell: CellAt, message: Message): (state: State) => Step
  /**
   * Data-first: the state, the cell and the message.
   *
   * **Example** (A cell being read ignores everything but opening)
   *
   * ```ts
   * import { CellAt, RecordKey } from "@beep/table-schema/Edit"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { initial } from "@inventory/data-table/CellEdit.data"
   * import { update } from "@inventory/data-table/CellEdit.rules"
   * import { Message } from "@inventory/data-table/values/Message.value"
   *
   * const cell = CellAt.make({ row: RecordKey.make("A-1"), property: PropertyApiName.make("quantity") })
   * update(initial, cell, Message.cases.Abandoned.make({})).state._tag // => "Reading"
   * ```
   */
  (state: State, cell: CellAt, message: Message): Step
} = dual(3, (state: State, cell: CellAt, message: Message): Step => stepOf(cell, state, message))
