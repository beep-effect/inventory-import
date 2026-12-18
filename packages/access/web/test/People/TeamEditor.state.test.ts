import { expect, it } from "@effect/vitest"

import * as TeamEditorState from "@inventory/access-web/People/TeamEditor.state"
import { DisplayName } from "@inventory/kernel/Text"

const editing = TeamEditorState.update(
  TeamEditorState.initial,
  TeamEditorState.Message.Open({ name: "Receiving" })
).state

it("only submits a nonblank name from the open editor", () => {
  const blank = TeamEditorState.update(editing, TeamEditorState.Message.Edit({ name: "  " })).state
  expect(TeamEditorState.update(blank, TeamEditorState.Message.Rename())).toEqual({ state: blank, intents: [] })
  const renamed = TeamEditorState.update(blank, TeamEditorState.Message.Edit({ name: "Dispatch" })).state
  expect(TeamEditorState.update(renamed, TeamEditorState.Message.Rename())).toEqual({
    state: TeamEditorState.initial,
    intents: [TeamEditorState.Intent.Rename({ name: DisplayName.make("Dispatch") })]
  })
  expect(TeamEditorState.update(TeamEditorState.initial, TeamEditorState.Message.Rename()).intents).toEqual([])
})

it("never deletes on open, cancel, a stale confirmation or a second press", () => {
  expect(TeamEditorState.update(editing, TeamEditorState.Message.Delete()).intents).toEqual([])
  const draft = TeamEditorState.update(editing, TeamEditorState.Message.Edit({ name: "Dispatch" })).state
  const ask = TeamEditorState.update(draft, TeamEditorState.Message.Ask())
  expect(ask).toEqual({ state: TeamEditorState.State.Confirming({ name: "Dispatch" }), intents: [] })
  expect(TeamEditorState.update(ask.state, TeamEditorState.Message.Rename()).intents).toEqual([])
  expect(TeamEditorState.update(ask.state, TeamEditorState.Message.Keep())).toEqual({ state: draft, intents: [] })
  const closed = TeamEditorState.update(ask.state, TeamEditorState.Message.Close()).state
  expect(TeamEditorState.update(closed, TeamEditorState.Message.Delete()).intents).toEqual([])
  const answer = TeamEditorState.update(ask.state, TeamEditorState.Message.Delete())
  expect(answer).toEqual({ state: TeamEditorState.initial, intents: [TeamEditorState.Intent.Delete()] })
  expect(TeamEditorState.update(answer.state, TeamEditorState.Message.Delete()).intents).toEqual([])
})
