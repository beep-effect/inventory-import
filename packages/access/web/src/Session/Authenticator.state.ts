/**
 * Authenticator enrollment, from account proof through verification and saving recovery codes.
 * Enrollment starts at {@link initial}. Each call to {@link update} applies a {@link Message} to the
 * current {@link State} and emits an {@link Intent} if a request is needed.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/enable-two-factor-dialog.tsx

import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { next, settingsUpdate } from "./SettingsTransition.rules.ts"

const secret = S.Redacted(S.String)
const refused = S.Boolean.annotateKey({ description: "Whether the last request at this step failed" })
const email = secret.annotateKey({ description: "The signed-in account's verified email address" })
const password = secret.annotateKey({ description: "The existing account password" })
const code = secret.annotateKey({ description: "The short-lived confirmation code" })
const backupCodes = S.Array(secret).annotateKey({ description: "The one-time recovery codes" })
const setup = {
  totpURI: secret.annotateKey({ description: "The private setup URI encoded for the authenticator app" }),
  backupCodes
}

/**
 * Where authenticator enrollment stands
 *
 * @see {@link State.Encoded} for the fields held at each step of authenticator enrollment
 * @category models
 */
export const State = S.TaggedUnion({
  Ready: {},
  Password: { refused },
  StartingWithPassword: {},
  Email: { email, sent: S.Boolean, refused },
  Sending: { email, sent: S.Boolean },
  StartingWithEmail: { email },
  Scan: { ...setup, refused },
  Verifying: setup,
  Codes: { backupCodes },
  Enabled: {}
}).pipe($I.annotate("AuthenticatorState", { description: "Where authenticator enrollment stands" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * The fields held at each step of authenticator enrollment.
   *
   * @see {@link State} for the schema that checks the fields held at each step of authenticator enrollment
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Ready" }
    | { readonly _tag: "Password"; readonly refused: boolean }
    | { readonly _tag: "StartingWithPassword" }
    | {
        readonly _tag: "Email"
        readonly email: Redacted.Redacted<string>
        readonly sent: boolean
        readonly refused: boolean
      }
    | { readonly _tag: "Sending"; readonly email: Redacted.Redacted<string>; readonly sent: boolean }
    | { readonly _tag: "StartingWithEmail"; readonly email: Redacted.Redacted<string> }
    | {
        readonly _tag: "Scan"
        readonly totpURI: Redacted.Redacted<string>
        readonly backupCodes: ReadonlyArray<Redacted.Redacted<string>>
        readonly refused: boolean
      }
    | {
        readonly _tag: "Verifying"
        readonly totpURI: Redacted.Redacted<string>
        readonly backupCodes: ReadonlyArray<Redacted.Redacted<string>>
      }
    | { readonly _tag: "Codes"; readonly backupCodes: ReadonlyArray<Redacted.Redacted<string>> }
    | { readonly _tag: "Enabled" }
}

/**
 * What happened during authenticator enrollment
 *
 * @see {@link Message.Encoded} for the events that advance authenticator enrollment
 * @category models
 */
export const Message = S.TaggedUnion({
  ChoosePassword: {},
  ChooseEmail: { email },
  SendCode: {},
  CodeSent: {},
  PasswordGiven: { password },
  EmailCodeGiven: { code },
  SetupIssued: setup,
  TotpGiven: { code },
  Verified: {},
  Failed: {},
  Done: {},
  Cancel: {}
}).pipe($I.annotate("AuthenticatorMessage", { description: "What happened during authenticator enrollment" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The events that advance authenticator enrollment.
   *
   * @see {@link Message} for the schema that checks the events that advance authenticator enrollment
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "ChoosePassword" }
    | { readonly _tag: "ChooseEmail"; readonly email: Redacted.Redacted<string> }
    | { readonly _tag: "SendCode" }
    | { readonly _tag: "CodeSent" }
    | { readonly _tag: "PasswordGiven"; readonly password: Redacted.Redacted<string> }
    | { readonly _tag: "EmailCodeGiven"; readonly code: Redacted.Redacted<string> }
    | {
        readonly _tag: "SetupIssued"
        readonly totpURI: Redacted.Redacted<string>
        readonly backupCodes: ReadonlyArray<Redacted.Redacted<string>>
      }
    | { readonly _tag: "TotpGiven"; readonly code: Redacted.Redacted<string> }
    | { readonly _tag: "Verified" }
    | { readonly _tag: "Failed" }
    | { readonly _tag: "Done" }
    | { readonly _tag: "Cancel" }
}

/**
 * The requests made during authenticator enrollment
 *
 * @see {@link Intent.Encoded} for the requests issued during authenticator enrollment
 * @category models
 */
export const Intent = S.TaggedUnion({
  StartWithPassword: { password },
  SendCode: { email },
  StartWithEmail: { email, code },
  Verify: { code }
}).pipe($I.annotate("AuthenticatorIntent", { description: "The requests made during authenticator enrollment" }))
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * The requests issued during authenticator enrollment.
   *
   * @see {@link Intent} for the schema that checks the requests issued during authenticator enrollment
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "StartWithPassword"; readonly password: Redacted.Redacted<string> }
    | { readonly _tag: "SendCode"; readonly email: Redacted.Redacted<string> }
    | {
        readonly _tag: "StartWithEmail"
        readonly email: Redacted.Redacted<string>
        readonly code: Redacted.Redacted<string>
      }
    | { readonly _tag: "Verify"; readonly code: Redacted.Redacted<string> }
}

/**
 * Enrollment starts in the `Ready` case of {@link State} with no secret material.
 *
 * @category constants
 */
export const initial: State = State.cases.Ready.make({})

const afterFailure = (state: State) =>
  State.match(state, {
    Ready: () => next(state),
    Password: () => next(state),
    StartingWithPassword: () => next(State.cases.Password.make({ refused: true })),
    Email: () => next(state),
    Sending: ({ email, sent }) => next(State.cases.Email.make({ email, sent, refused: true })),
    StartingWithEmail: ({ email }) => next(State.cases.Email.make({ email, sent: true, refused: true })),
    Scan: () => next(state),
    Verifying: ({ totpURI, backupCodes }) => next(State.cases.Scan.make({ totpURI, backupCodes, refused: true })),
    Codes: () => next(state),
    Enabled: () => next(state)
  })

/**
 * Apply a {@link Message} to advance the enrollment {@link State} and emit an {@link Intent} if the next step
 * needs a request. {@link settingsUpdate} supports both `update(state, message)` and `update(message)` in a pipe.
 *
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) =>
  Message.match(message, {
    ChoosePassword: () =>
      State.guards.Ready(state) ? next(State.cases.Password.make({ refused: false })) : next(state),
    ChooseEmail: ({ email }) =>
      State.guards.Ready(state) ? next(State.cases.Email.make({ email, sent: false, refused: false })) : next(state),
    SendCode: () =>
      State.guards.Email(state)
        ? {
            state: State.cases.Sending.make({ email: state.email, sent: state.sent }),
            intents: [Intent.cases.SendCode.make({ email: state.email })]
          }
        : next(state),
    CodeSent: () =>
      State.guards.Sending(state)
        ? next(State.cases.Email.make({ email: state.email, sent: true, refused: false }))
        : next(state),
    PasswordGiven: ({ password }) =>
      State.guards.Password(state)
        ? {
            state: State.cases.StartingWithPassword.make({}),
            intents: [Intent.cases.StartWithPassword.make({ password })]
          }
        : next(state),
    EmailCodeGiven: ({ code }) =>
      State.guards.Email(state) && state.sent
        ? {
            state: State.cases.StartingWithEmail.make({ email: state.email }),
            intents: [Intent.cases.StartWithEmail.make({ email: state.email, code })]
          }
        : next(state),
    SetupIssued: ({ totpURI, backupCodes }) =>
      State.guards.StartingWithPassword(state) || State.guards.StartingWithEmail(state)
        ? next(State.cases.Scan.make({ totpURI, backupCodes, refused: false }))
        : next(state),
    TotpGiven: ({ code }) =>
      State.guards.Scan(state)
        ? {
            state: State.cases.Verifying.make({ totpURI: state.totpURI, backupCodes: state.backupCodes }),
            intents: [Intent.cases.Verify.make({ code })]
          }
        : next(state),
    Verified: () =>
      State.guards.Verifying(state) ? next(State.cases.Codes.make({ backupCodes: state.backupCodes })) : next(state),
    Failed: () => afterFailure(state),
    Done: () => (State.guards.Codes(state) ? next(State.cases.Enabled.make({})) : next(state)),
    Cancel: () =>
      State.guards.Password(state) || State.guards.Email(state) || State.guards.Scan(state)
        ? next(initial)
        : next(state)
  })
)
