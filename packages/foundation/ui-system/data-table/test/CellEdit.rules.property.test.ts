/**
 * The six things one cell's editing always holds, over arbitrary states and message sequences: Escape never leads to a
 * save before the editor opens again; no save sends its own before; every save carries its editor's opened revision,
 * or the stored revision a conflict showed; only KeptMine leaves a conflict with a save; no answer moves focus; and a
 * save on its way changes only on its answer.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { CellAt, EditValue } from "@beep/table-schema/Edit"

import type { Step } from "@inventory/data-table/CellEdit.rules"
import { update } from "@inventory/data-table/CellEdit.rules"
import { DraftReading } from "@inventory/data-table/values/DraftReading.value"
import { Intent } from "@inventory/data-table/values/Intent.value"
import { Message } from "@inventory/data-table/values/Message.value"
import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
import { State } from "@inventory/data-table/values/State.value"

const sameValue = S.toEquivalence(EditValue)
const Messages = S.Array(Message).check(S.isMaxLength(10))

// Every step of a run from `state`: the state before it, the message, and what it gave.
const run: {
  (state: State, messages: ReadonlyArray<Message>): (cell: CellAt) => ReadonlyArray<readonly [State, Message, Step]>
  (cell: CellAt, state: State, messages: ReadonlyArray<Message>): ReadonlyArray<readonly [State, Message, Step]>
} = dual(
  3,
  (cell: CellAt, state: State, messages: ReadonlyArray<Message>): ReadonlyArray<readonly [State, Message, Step]> =>
    A.reduce(messages, { state, steps: A.empty<readonly [State, Message, Step]>() }, (acc, message) => {
      const next = update(acc.state, cell, message)
      return { state: next.state, steps: A.append(acc.steps, [acc.state, message, next] as const) }
    }).steps
)

const saves = (step: Step) => A.filter(step.intents, Intent.guards.Save)

describe("one cell's editing as schemas", () => {
  it.each([
    ["DraftReading", DraftReading],
    ["SaveAnswer", SaveAnswer],
    ["State", State],
    ["Message", Message],
    ["Intent", Intent]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 40 })
  })

  it.effect("a state encodes and decodes back to itself", () =>
    new TestSchema.Asserts(State).verifyRoundTripEffect({ runs: 40 })
  )
})

describe("what one cell's editing always holds", () => {
  it.prop(
    "1. Escape never yields a save, whatever follows it, until the next Opened",
    [CellAt, State, Messages],
    ([cell, state, messages]) => {
      // Saving has no editor to press Escape in: the box closed when the save was sent.
      if (State.guards.Saving(state)) return
      const after = update(state, cell, Message.cases.Abandoned.make({}))
      expect(saves(after)).toEqual([])
      const untilOpened = A.takeWhile(messages, (message) => !Message.guards.Opened(message))
      A.forEach(run(cell, after.state, untilOpened), ([, , step]) => expect(saves(step)).toEqual([]))
    },
    { arbitrary: { runs: 150 } }
  )

  it.prop(
    "2. no save has an after equal to its before",
    [CellAt, State, Messages],
    ([cell, state, messages]) => {
      A.forEach(run(cell, state, messages), ([, , step]) =>
        A.forEach(saves(step), ({ edit }) => expect(sameValue(edit.after, edit.before)).toBe(false))
      )
    },
    { arbitrary: { runs: 150 } }
  )

  it.prop(
    "3. every save carries its editor's opened revision, or after KeptMine the stored revision the conflict showed",
    [CellAt, State, Messages],
    ([cell, state, messages]) => {
      A.forEach(run(cell, state, messages), ([before, message, step]) =>
        A.forEach(saves(step), ({ edit }) => {
          const expected = State.match(before, {
            Reading: () => -1,
            Editing: ({ revision }) => revision,
            Saving: () => -1,
            Refused: ({ edit: refused }) => refused.revision,
            Conflicted: ({ revision }) => (Message.guards.KeptMine(message) ? revision : -1)
          })
          expect(edit.revision).toBe(expected)
          expect([edit.row, edit.property]).toEqual([cell.row, cell.property])
        })
      )
    },
    { arbitrary: { runs: 150 } }
  )

  it.prop(
    "4. no message but KeptMine leaves Conflicted with a save",
    [CellAt, State, Message],
    ([cell, state, message]) => {
      if (!State.guards.Conflicted(state) || Message.guards.KeptMine(message)) return
      expect(saves(update(state, cell, message))).toEqual([])
    },
    { arbitrary: { runs: 200 } }
  )

  it.prop(
    "5. Answered never yields a move",
    [CellAt, State, SaveAnswer],
    ([cell, state, answer]) => {
      const step = update(state, cell, Message.cases.Answered.make({ answer }))
      expect(A.filter(step.intents, Intent.guards.Move)).toEqual([])
    },
    { arbitrary: { runs: 200 } }
  )

  it.prop(
    "6. Saving changes only on Answered",
    [CellAt, State, Message],
    ([cell, state, message]) => {
      if (!State.guards.Saving(state) || Message.guards.Answered(message)) return
      expect(update(state, cell, message)).toEqual({ state, intents: [] })
    },
    { arbitrary: { runs: 200 } }
  )
})
