/**
 * The result ({@link Transition}) and calling conventions ({@link SettingsUpdate}) shared by the security forms.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

/**
 * The next visible form and any requests its atoms must run. Use {@link next} when only the form changes.
 *
 * @category models
 */
export interface Transition<State, Intent> {
  readonly state: State
  readonly intents: ReadonlyArray<Intent>
}

/**
 * Apply a message to a security form. {@link settingsUpdate} supports both calling conventions.
 *
 * @category models
 */
export interface SettingsUpdate<State, Message, Intent> {
  /** Supply the message first in a pipe. */
  (message: Message): (state: State) => Transition<State, Intent>
  /** Advance the form from its current state. */
  (state: State, message: Message): Transition<State, Intent>
}

/**
 * Build a {@link Transition} that changes the visible form without sending a request.
 *
 * @category constructors
 */
export const next = <State>(state: State): Transition<State, never> => ({ state, intents: [] })

/**
 * Support both calling forms of {@link SettingsUpdate} for a security form's transition rule.
 *
 * @category constructors
 */
export const settingsUpdate = <State, Message, Intent>(
  step: (input: { readonly state: State; readonly message: Message }) => Transition<State, Intent>
): SettingsUpdate<State, Message, Intent> => dual(2, (state: State, message: Message) => step({ state, message }))
