/**
 * The confirmation and one-time result of replacing recovery codes.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/regenerate-backup-codes-dialog.tsx

import type * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { next, settingsUpdate } from "./SettingsTransition.rules.ts"

const codes = S.String.pipe(S.Redacted, S.Array).annotateKey({ description: "The replacement recovery codes" })
const secret = S.Redacted(S.String)
const password = S.Option(secret).annotateKey({
  description: "The current password if the account has one"
})

/**
 * Where replacement recovery codes stand
 *
 * @see {@link State.Encoded} for the fields held at each step of recovery code replacement
 * @category models
 */
export const State = S.TaggedUnion({
  Ready: {},
  Confirming: { refused: S.Boolean },
  Replacing: {},
  Codes: { codes }
}).pipe($I.annotate("RecoveryCodesState", { description: "Where replacement recovery codes stand" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * The fields held at each step of recovery code replacement.
   *
   * @see {@link State} for the schema that checks the fields held at each step of recovery code replacement
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Ready" }
    | { readonly _tag: "Confirming"; readonly refused: boolean }
    | { readonly _tag: "Replacing" }
    | { readonly _tag: "Codes"; readonly codes: ReadonlyArray<Redacted.Redacted<string>> }
}

/**
 * What happened while replacing recovery codes
 *
 * @see {@link Message.Encoded} for the events that advance recovery code replacement
 * @category models
 */
export const Message = S.TaggedUnion({
  Start: {},
  Confirm: { password },
  Replaced: { codes },
  Failed: {},
  Cancel: {},
  Done: {}
}).pipe($I.annotate("RecoveryCodesMessage", { description: "What happened while replacing recovery codes" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The events that advance recovery code replacement.
   *
   * @see {@link Message} for the schema that checks the events that advance recovery code replacement
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Start" }
    | { readonly _tag: "Confirm"; readonly password: O.Option<Redacted.Redacted<string>> }
    | { readonly _tag: "Replaced"; readonly codes: ReadonlyArray<Redacted.Redacted<string>> }
    | { readonly _tag: "Failed" }
    | { readonly _tag: "Cancel" }
    | { readonly _tag: "Done" }
}

/**
 * The request to issue replacement recovery codes
 *
 * @see {@link Intent.Encoded} for the requests issued during recovery code replacement
 * @category models
 */
export const Intent = S.TaggedUnion({ Replace: { password } }).pipe(
  $I.annotate("RecoveryCodesIntent", { description: "The request to issue replacement recovery codes" })
)
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * The requests issued during recovery code replacement.
   *
   * @see {@link Intent} for the schema that checks the requests issued during recovery code replacement
   * @category models
   */
  export type Encoded = { readonly _tag: "Replace"; readonly password: O.Option<Redacted.Redacted<string>> }
}

/**
 * In the `Ready` case of {@link State}, no replacement is pending.
 *
 * @category constants
 */
export const initial: State = State.cases.Ready.make({})

/**
 * Apply a {@link Message} to the current {@link State}. Only a confirmation in `Confirming` emits a
 * replacement request ({@link Intent}), so repeated confirmations are ignored while it is pending.
 * {@link settingsUpdate} lets callers pass the state and message together or pipe the state into `update(message)`.
 * Both forms return the next state and any requests to run.
 *
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) =>
  Message.match(message, {
    Start: () => (State.guards.Ready(state) ? next(State.cases.Confirming.make({ refused: false })) : next(state)),
    Confirm: ({ password }) =>
      State.guards.Confirming(state)
        ? { state: State.cases.Replacing.make({}), intents: [Intent.cases.Replace.make({ password })] }
        : next(state),
    Replaced: ({ codes }) => (State.guards.Replacing(state) ? next(State.cases.Codes.make({ codes })) : next(state)),
    Failed: () => (State.guards.Replacing(state) ? next(State.cases.Confirming.make({ refused: true })) : next(state)),
    Cancel: () => (State.guards.Confirming(state) ? next(initial) : next(state)),
    Done: () => (State.guards.Codes(state) ? next(initial) : next(state))
  })
)
