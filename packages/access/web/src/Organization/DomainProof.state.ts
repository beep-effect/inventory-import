/**
 * {@link update} tracks the domain proof {@link State} for one connection.
 * Keep the TXT record visible during verification and after a failed check.
 *
 * @packageDocumentation
 */

import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { next, settingsUpdate } from "../Session/SettingsTransition.rules.ts"
import { $I } from "../internal/identity.ts"

const token = S.Redacted(S.NonEmptyString).annotateKey({ description: "The TXT value issued for this provider" })

/** Where the connection's DNS proof stands
 *
 * @see {@link State.Encoded} for the fields carried by each case.
 * @category models
 */
export const State = S.TaggedUnion({
  Pending: {},
  Asking: {},
  Missing: {},
  Ready: { token },
  Checking: { token },
  Failed: { token },
  Verified: {}
}).pipe($I.annotate("DomainProofState", { description: "Where the connection's DNS proof stands" }))
export type State = typeof State.Type
export declare namespace State {
  /** The fields carried by each case of the domain proof state.
   * @see {@link State} for the cases
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Pending" }
    | { readonly _tag: "Asking" }
    | { readonly _tag: "Missing" }
    | { readonly _tag: "Ready"; readonly token: Redacted.Redacted<string> }
    | { readonly _tag: "Checking"; readonly token: Redacted.Redacted<string> }
    | { readonly _tag: "Failed"; readonly token: Redacted.Redacted<string> }
    | { readonly _tag: "Verified" }
}

/** Actions and replies during domain verification
 *
 * @see {@link Message.Encoded} for the fields carried by each case.
 * @category models
 */
export const Message = S.TaggedUnion({
  Request: {},
  Received: { token },
  Verify: {},
  Verified: {},
  Failed: {}
}).pipe($I.annotate("DomainProofMessage", { description: "Actions and replies during domain verification" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /** The fields carried by each case of the domain proof message.
   * @see {@link Message} for the cases
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Request" }
    | { readonly _tag: "Received"; readonly token: Redacted.Redacted<string> }
    | { readonly _tag: "Verify" }
    | { readonly _tag: "Verified" }
    | { readonly _tag: "Failed" }
}

/** A request for a TXT value or a check of DNS
 *
 * @see {@link Intent.Encoded} for the fields carried by each case.
 * @category models
 */
export const Intent = S.TaggedUnion({ Request: {}, Verify: {} }).pipe(
  $I.annotate("DomainProofIntent", { description: "A request for a TXT value or a check of DNS" })
)
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /** The fields carried by each case of the domain proof intent.
   * @see {@link Intent} for the cases
   * @category models
   */
  export type Encoded = { readonly _tag: "Request" } | { readonly _tag: "Verify" }
}

/**
 * The Pending {@link State} from which {@link update} starts a connection's domain proof.
 *
 * @category constants
 */
export const initial: State = State.cases.Pending.make({})

/** Issue one {@link Intent} at a time and accept only the {@link Message} expected by the current {@link State}.
 * Start each connection's verification from {@link initial}.
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) =>
  Message.match(message, {
    Request: () =>
      State.guards.Pending(state) || State.guards.Missing(state) || State.guards.Failed(state)
        ? { state: State.cases.Asking.make({}), intents: [Intent.cases.Request.make({})] }
        : next(state),
    Received: ({ token }) => next(State.guards.Asking(state) ? State.cases.Ready.make({ token }) : state),
    Verify: () =>
      State.guards.Ready(state) || State.guards.Failed(state)
        ? { state: State.cases.Checking.make({ token: state.token }), intents: [Intent.cases.Verify.make({})] }
        : next(state),
    Verified: () => next(State.guards.Checking(state) ? State.cases.Verified.make({}) : state),
    Failed: () =>
      next(
        State.guards.Asking(state)
          ? State.cases.Missing.make({})
          : State.guards.Checking(state)
            ? State.cases.Failed.make({ token: state.token })
            : state
      )
  })
)
