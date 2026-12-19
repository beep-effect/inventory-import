/**
 * One team's name draft and the extra question before deletion.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/organization/organization-teams.tsx

import * as Data from "effect/Data"
import * as O from "effect/Option"

import { DisplayName } from "@inventory/kernel/Text"

import { next, settingsUpdate } from "../Session/SettingsTransition.rules.ts"

type Draft = { readonly name: string }

export type State = Data.TaggedEnum<{
  readonly Closed: {}
  readonly Editing: Draft
  readonly Confirming: Draft
}>

/** The draft remains intact if the admin keeps the team.
 * The `Keep` case of {@link Message} returns from `Confirming` to `Editing` with the same name.
 * @category models
 */
export const State = Data.taggedEnum<State>()

export type Message = Data.TaggedEnum<{
  readonly Open: Draft
  readonly Edit: Draft
  readonly Close: {}
  readonly Rename: {}
  readonly Ask: {}
  readonly Keep: {}
  readonly Delete: {}
}>

/** Actions available in the team dialog.
 * {@link update} decides what each action does in the current state.
 * @category models
 */
export const Message = Data.taggedEnum<Message>()

export type Intent = Data.TaggedEnum<{
  readonly Rename: { readonly name: DisplayName }
  readonly Delete: {}
}>

/** A validated request for the team that owns this dialog. A rename requires a valid {@link DisplayName}.
 * @category models
 */
export const Intent = Data.taggedEnum<Intent>()

/** The team dialog starts in the `Closed` case of {@link State}.
 * @category constants
 */
export const initial: State = State.Closed()

/** Only an explicit `Delete` {@link Message} in the `Confirming` case of {@link State} produces a delete {@link Intent}.
 * {@link settingsUpdate} supports both `(state, message)` and `(message)(state)`. Each returns the next state and any intents.
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) => {
  const unchanged = next(state)
  return Message.$match(message, {
    Open: ({ name }) => next(State.Editing({ name })),
    Close: () => next(initial),
    Edit: ({ name }) => (State.$is("Editing")(state) ? next(State.Editing({ name })) : unchanged),
    Rename: () =>
      State.$is("Editing")(state)
        ? O.match(DisplayName.decodeOption(state.name), {
            onNone: () => unchanged,
            onSome: (name) => ({ state: initial, intents: [Intent.Rename({ name })] })
          })
        : unchanged,
    Ask: () => (State.$is("Editing")(state) ? next(State.Confirming({ name: state.name })) : unchanged),
    Keep: () => (State.$is("Confirming")(state) ? next(State.Editing({ name: state.name })) : unchanged),
    Delete: () => (State.$is("Confirming")(state) ? { state: initial, intents: [Intent.Delete()] } : unchanged)
  })
})
