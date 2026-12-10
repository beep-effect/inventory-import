/**
 * One cell's editing, cell by cell of its table: every state by every message, a dash where nothing changes and no
 * work is asked for, and each note of the table as its own case.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { CellAt, CellEdit, EditProblem, EditValue, RecordKey, SavedEdit } from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import { initial } from "@inventory/data-table/CellEdit.data"
import type { Step } from "@inventory/data-table/CellEdit.rules"
import { update } from "@inventory/data-table/CellEdit.rules"
import { DraftReading } from "@inventory/data-table/values/DraftReading.value"
import { Intent } from "@inventory/data-table/values/Intent.value"
import { Message } from "@inventory/data-table/values/Message.value"
import type { Refusal } from "@inventory/data-table/values/Refusal.value"
import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
import { State } from "@inventory/data-table/values/State.value"

const cell = CellAt.make({
  row: RecordKey.make("00000001-0000-4000-8000-000000000012"),
  property: PropertyApiName.make("quantityOnHand")
})
const whole = (value: number) => EditValue.cases.Integer.make({ value })
const problem = EditProblem.make({
  property: cell.property,
  words: "Qty on hand is not a whole number. Write it as digits, for example 120."
})

const edit = CellEdit.make(Struct.assign(cell, { before: whole(8), after: whole(12), revision: 1 }))
const editing = State.cases.Editing.make({ draft: "12", problem: O.none(), before: whole(8), revision: 1 })
const saving = State.cases.Saving.make({ draft: "12", edit })
const refused = (refusal: Refusal) => State.cases.Refused.make({ draft: "12", edit, refusal, problem })
const conflicted = State.cases.Conflicted.make({ draft: "12", edit, stored: whole(10), revision: 2 })

const read = (value: EditValue) => DraftReading.cases.Read.make({ value })
const opened = Message.cases.Opened.make({ before: whole(8), text: "8", revision: 1 })
const typed = Message.cases.Typed.make({ text: "13" })
const confirmed = Message.cases.Confirmed.make({ reading: read(whole(12)), leave: "Stay" })
const abandoned = Message.cases.Abandoned.make({})
const answered = Message.cases.Answered.make({ answer: SaveAnswer.cases.Saved.make({ saved: 2 }) })
const keptMine = Message.cases.KeptMine.make({})
const tookStored = Message.cases.TookStored.make({})

const step: {
  (message: Message): (state: State) => Step
  (state: State, message: Message): Step
} = dual(2, (state: State, message: Message): Step => update(state, cell, message))
const reading = { state: initial, intents: [] }

describe("each dash of the table: no change, no work", () => {
  const dashes: ReadonlyArray<readonly [string, State, ReadonlyArray<Message>]> = [
    ["Reading", initial, [typed, confirmed, abandoned, answered, keptMine, tookStored]],
    ["Editing", editing, [opened, answered, keptMine, tookStored]],
    ["Saving", saving, [opened, typed, confirmed, abandoned, keptMine, tookStored]],
    ["Refused", refused("Invalid"), [opened, answered, keptMine, tookStored]],
    ["Conflicted", conflicted, [opened, typed, confirmed, answered]]
  ]
  it.each(dashes)("%s", (_name, state, messages) => {
    A.forEach(messages, (message) => expect(step(state, message)).toEqual({ state, intents: [] }))
  })

  it("NotAllowed and Gone take neither typing nor a confirm: typing cannot fix them, and nothing offers a retry", () => {
    A.forEach([refused("NotAllowed"), refused("Gone")], (state) => {
      expect(step(state, typed)).toEqual({ state, intents: [] })
      expect(step(state, confirmed)).toEqual({ state, intents: [] })
    })
  })
})

describe("each change the table names", () => {
  it("(a) Reading, Opened: the editor opens on the value, its text and the revision, with no problem", () => {
    expect(step(initial, opened)).toEqual({
      state: State.cases.Editing.make({ draft: "8", problem: O.none(), before: whole(8), revision: 1 }),
      intents: []
    })
  })

  it("(b) Editing, Typed: the new draft, the problem cleared", () => {
    const wrong = { ...editing, problem: O.some(problem) }
    expect(step(wrong, typed)).toEqual({ state: { ...editing, draft: "13", problem: O.none() }, intents: [] })
  })

  it("(c) a draft that does not read stays open with the problem, and Tab does not leave the cell", () => {
    const unread = Message.cases.Confirmed.make({ reading: DraftReading.cases.Unread.make({ problem }), leave: "Next" })
    expect(step(editing, unread)).toEqual({ state: { ...editing, problem: O.some(problem) }, intents: [] })
  })

  it("(c) the opened value again closes the editor and moves, sending nothing", () => {
    const same = Message.cases.Confirmed.make({ reading: read(whole(8)), leave: "Next" })
    expect(step(editing, same)).toEqual({ state: initial, intents: [Intent.cases.Move.make({ leave: "Next" })] })
  })

  it("(c) another value is sent at the opened revision, and focus moves in the same step", () => {
    const tab = Message.cases.Confirmed.make({ reading: read(whole(12)), leave: "Next" })
    expect(step(editing, tab)).toEqual({
      state: saving,
      intents: [Intent.cases.Save.make({ edit }), Intent.cases.Move.make({ leave: "Next" })]
    })
  })

  it("Editing, Abandoned: back to reading", () => {
    expect(step(editing, abandoned)).toEqual(reading)
  })

  it("(d) Saved: reading, and the stored edit logged", () => {
    expect(step(saving, answered)).toEqual({
      state: initial,
      intents: [Intent.cases.Log.make({ saved: SavedEdit.make(Struct.assign(edit, { saved: 2 })) })]
    })
  })

  it("(d) Refused: the draft kept, with the source's words", () => {
    const answer = SaveAnswer.cases.Refused.make({ refusal: "Unavailable", problem })
    expect(step(saving, Message.cases.Answered.make({ answer }))).toEqual({
      state: refused("Unavailable"),
      intents: []
    })
  })

  it("(d) ChangedMeanwhile: the person's value beside the stored one and its revision", () => {
    const answer = SaveAnswer.cases.ChangedMeanwhile.make({ stored: whole(10), revision: 2 })
    expect(step(saving, Message.cases.Answered.make({ answer }))).toEqual({ state: conflicted, intents: [] })
  })

  it("(d) ChangedMeanwhile to the very value sent: nothing is left to choose", () => {
    const answer = SaveAnswer.cases.ChangedMeanwhile.make({ stored: whole(12), revision: 2 })
    expect(step(saving, Message.cases.Answered.make({ answer }))).toEqual(reading)
  })

  it("(e) Invalid and Unavailable: typing reopens on the edit's before and revision with the new draft", () => {
    A.forEach(["Invalid", "Unavailable"] as const, (refusal) =>
      expect(step(refused(refusal), typed)).toEqual({
        state: State.cases.Editing.make({ draft: "13", problem: O.none(), before: whole(8), revision: 1 }),
        intents: []
      })
    )
  })

  it("(f) Invalid and Unavailable: Enter sends again at the edit's revision", () => {
    A.forEach(["Invalid", "Unavailable"] as const, (refusal) =>
      expect(step(refused(refusal), confirmed)).toEqual({
        state: saving,
        intents: [Intent.cases.Save.make({ edit }), Intent.cases.Move.make({ leave: "Stay" })]
      })
    )
  })

  it("(f) focus leaving a refused editor is no confirm", () => {
    const away = Message.cases.Confirmed.make({ reading: read(whole(12)), leave: "Away" })
    expect(step(refused("Invalid"), away)).toEqual({ state: refused("Invalid"), intents: [] })
  })

  it("Refused, Abandoned: back to reading", () => {
    A.forEach(["Invalid", "NotAllowed", "Unavailable", "Gone"] as const, (refusal) =>
      expect(step(refused(refusal), abandoned)).toEqual(reading)
    )
  })

  it("(g) KeptMine: the person's value sent with the stored value as its before, at the stored revision", () => {
    const mine = CellEdit.make(Struct.assign(cell, { before: whole(10), after: whole(12), revision: 2 }))
    expect(step(conflicted, keptMine)).toEqual({
      state: State.cases.Saving.make({ draft: "12", edit: mine }),
      intents: [Intent.cases.Save.make({ edit: mine })]
    })
  })

  it("Conflicted, TookStored and Abandoned: back to reading", () => {
    expect(step(conflicted, tookStored)).toEqual(reading)
    expect(step(conflicted, abandoned)).toEqual(reading)
  })

  it("a blur that follows Escape arrives in Reading and does nothing", () => {
    const closed = step(editing, abandoned).state
    const away = Message.cases.Confirmed.make({ reading: read(whole(12)), leave: "Away" })
    expect(step(closed, away)).toEqual(reading)
  })

  it("a second Enter on a cell that is saving neither reopens it nor loses its save", () => {
    expect(step(saving, opened)).toEqual({ state: saving, intents: [] })
  })
})
