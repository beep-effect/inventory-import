/**
 * One password change at a time, including the wait for a fresh sign-in.
 * {@link update} ignores a second submission while {@link State} is Changing.
 *
 * @packageDocumentation
 */

import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { ChangePasswordProblem } from "./ChangePassword.catalog.ts"
import { next, settingsUpdate } from "./SettingsTransition.rules.ts"

const passwords = {
  currentPassword: S.Redacted(S.String).annotateKey({ description: "The password the member uses now" }),
  newPassword: S.Redacted(S.String).annotateKey({ description: "The password to set" })
}

const problem = ChangePasswordProblem.annotateKey({ description: "The refusal shown in the form" })

/**
 * Where the password change stands
 *
 * @see {@link State.Encoded} for the fields held at each step of a password change
 * @category models
 */
export const State = S.TaggedUnion({
  Ready: {},
  Changing: {},
  Changed: {},
  Refused: { problem }
}).pipe($I.annotate("ChangePasswordState", { description: "Where the password change stands" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * The fields held at each step of a password change.
   *
   * @see {@link State} for the schema that checks the fields held at each step of a password change
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Ready" }
    | { readonly _tag: "Changing" }
    | { readonly _tag: "Changed" }
    | { readonly _tag: "Refused"; readonly problem: ChangePasswordProblem.Encoded }
}

/**
 * A password submission or its answer
 *
 * @see {@link Message.Encoded} for the events that advance a password change
 * @category models
 */
export const Message = S.TaggedUnion({
  Submitted: passwords,
  Changed: {},
  Refused: { problem }
}).pipe($I.annotate("ChangePasswordMessage", { description: "A password submission or its answer" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The events that advance a password change.
   *
   * @see {@link Message} for the schema that checks the events that advance a password change
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Submitted"
        readonly currentPassword: Redacted.Redacted<string>
        readonly newPassword: Redacted.Redacted<string>
      }
    | { readonly _tag: "Changed" }
    | { readonly _tag: "Refused"; readonly problem: ChangePasswordProblem.Encoded }
}

/**
 * Send the redacted passwords to the driver
 *
 * @see {@link Intent.Encoded} for the requests issued during a password change
 * @category models
 */
export const Intent = S.TaggedUnion({ Change: passwords }).pipe(
  $I.annotate("ChangePasswordIntent", { description: "Send the redacted passwords to the driver" })
)
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * The requests issued during a password change.
   *
   * @see {@link Intent} for the schema that checks the requests issued during a password change
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Change"
    readonly currentPassword: Redacted.Redacted<string>
    readonly newPassword: Redacted.Redacted<string>
  }
}

/** The form starts in the `Ready` case of {@link State} before {@link update} handles the first submission.
 * @category constants
 */
export const initial: State = State.cases.Ready.make({})

/** Apply a form {@link Message} and emit at most one password change {@link Intent}.
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) =>
  Message.match(message, {
    Submitted: ({ currentPassword, newPassword }) =>
      State.guards.Changing(state)
        ? next(state)
        : {
            state: State.cases.Changing.make({}),
            intents: [Intent.cases.Change.make({ currentPassword, newPassword })]
          },
    Changed: () => next(State.guards.Changing(state) ? State.cases.Changed.make({}) : state),
    Refused: ({ problem }) => next(State.guards.Changing(state) ? State.cases.Refused.make({ problem }) : state)
  })
)
