/**
 * The list and one confirmed removal for either account settings panel.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"

interface Row {
  readonly id: string
}

type Rows<R> = { readonly rows: ReadonlyArray<R> }

type Notice = Data.TaggedEnum<{
  readonly Removed: {}
  readonly RemoveFailed: {}
}>

/** The last removal's outcome in the Ready case of {@link State}. @category models */
export const Notice = Data.taggedEnum<Notice>()

export type State<R> = Data.TaggedEnum<{
  readonly Loading: {}
  readonly LoadFailed: {}
  readonly Ready: Rows<R> & { readonly notice: O.Option<Notice> }
  readonly Confirming: Rows<R> & { readonly row: R }
  readonly Removing: Rows<R> & { readonly row: R }
}>

interface StateCases extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: State<this["A"]>
}

/**
 * Where the list stands and which row, if any, is being removed.
 * {@link update} advances the list as actions and replies arrive.
 * @category models
 */
export const State = Data.taggedEnum<StateCases>()

export type Message<R> = Data.TaggedEnum<{
  readonly Loaded: Rows<R>
  readonly LoadFailed: {}
  readonly Retry: {}
  readonly Choose: { readonly id: string }
  readonly Cancel: {}
  readonly Confirm: {}
  readonly Removed: {}
  readonly RemoveFailed: {}
}>

interface MessageCases extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Message<this["A"]>
}

/** User actions and account driver replies handled by {@link update}. @category models */
export const Message = Data.taggedEnum<MessageCases>()

export type Intent<R> = Data.TaggedEnum<{
  readonly Load: {}
  readonly Remove: { readonly row: R }
}>

interface IntentCases extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Intent<this["A"]>
}

/** Work {@link update} asks the list atoms to perform. @category models */
export const Intent = Data.taggedEnum<IntentCases>()

/** The Loading case of {@link State} while the panel reads its list. @category constants */
export const initial = State.Loading()

interface Transition<R> {
  readonly state: State<R>
  readonly intents: ReadonlyArray<Intent<R>>
}

const ready = <R>(rows: ReadonlyArray<R>): State<R> => State.Ready({ rows, notice: O.none() })

/** Apply a {@link Message} to produce the next {@link State} and any {@link Intent} to run. A second
 * confirmation cannot start another removal while the first is waiting. @category programs */
export const update: {
  /**
   * Data-last form for piping a list through a change.
   *
   * **Example** (The first list request fails)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as AccountSessionsListState from "@inventory/access-web/Session/AccountSessionsList.state"
   *
   * const failed = AccountSessionsListState.Message.LoadFailed()
   * pipe(AccountSessionsListState.initial, AccountSessionsListState.update(failed)).state._tag // => "LoadFailed"
   * ```
   */
  <R extends Row>(message: Message<R>): (state: State<R>) => Transition<R>
  /**
   * Data-first form for applying a change to the current list.
   *
   * **Example** (The first session arrives)
   *
   * ```ts
   * import * as AccountSessionsListState from "@inventory/access-web/Session/AccountSessionsList.state"
   *
   * const loaded = AccountSessionsListState.Message.Loaded({ rows: [{ id: "current" }] })
   * AccountSessionsListState.update(AccountSessionsListState.initial, loaded).state._tag // => "Ready"
   * ```
   */
  <R extends Row>(state: State<R>, message: Message<R>): Transition<R>
} = dual(2, <R extends Row>(state: State<R>, message: Message<R>): Transition<R> => {
  const keep = { state, intents: [] }
  const change = (next: State<R>): Transition<R> => ({ state: next, intents: [] })
  return Message.$match(message, {
    Loaded: ({ rows }) => (State.$is("Loading")(state) ? change(ready(rows)) : keep),
    LoadFailed: () => (State.$is("Loading")(state) ? change(State.LoadFailed()) : keep),
    Retry: () => (State.$is("LoadFailed")(state) ? { state: initial, intents: [Intent.Load()] } : keep),
    Choose: ({ id }) => {
      if (!State.$is("Ready")(state)) return keep
      const { rows } = state
      return O.match(
        A.findFirst(rows, (row) => row.id === id),
        {
          onNone: () => keep,
          onSome: (row) => change(State.Confirming({ rows, row }))
        }
      )
    },
    Cancel: () => (State.$is("Confirming")(state) ? change(ready(state.rows)) : keep),
    Confirm: () => {
      if (!State.$is("Confirming")(state)) return keep
      const { row, rows } = state
      return { state: State.Removing({ rows, row }), intents: [Intent.Remove({ row })] }
    },
    Removed: () =>
      State.$is("Removing")(state)
        ? change(
            State.Ready({
              rows: A.filter(state.rows, (row) => row.id !== state.row.id),
              notice: O.some(Notice.Removed())
            })
          )
        : keep,
    RemoveFailed: () =>
      State.$is("Removing")(state)
        ? change(State.Ready({ rows: state.rows, notice: O.some(Notice.RemoveFailed()) }))
        : keep
  })
})
