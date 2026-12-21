/**
 * The in-place fresh sign-in. The action waits through both proofs and runs again only after the browser returns to
 * the account and workspace that asked for it.
 *
 * **Details**
 *
 * decision: 2026-12-16-a-fresh-sign-in-is-asked-in-place
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { SecondFactorMethod, SecondFactorProof } from "@beep/better-auth/ClientSchema"

import { $I } from "../internal/identity.ts"
import { FreshSignInProblem } from "./FreshSignIn.catalog.ts"
import { FreshWay } from "./values/FreshWay.value.ts"

const secret = S.Redacted(S.String)
const passkeyAvailable = S.Boolean.annotateKey({ description: "Whether this account can use a passkey on this site" })
const emailCodeAvailable = S.Boolean.annotateKey({ description: "Whether this site sends sign-in codes" })
const problem = S.OptionFromNullOr(FreshSignInProblem).annotateKey({
  description: "The last refusal; none until a proof is refused"
})
const methods = S.Array(SecondFactorMethod).annotateKey({ description: "The second factors Better Auth offered" })
const choices = { way: FreshWay, passkeyAvailable, emailCodeAvailable }
const challenge = { ...choices, methods, proof: SecondFactorProof }

/**
 * Where a fresh sign-in stands
 *
 * @see {@link State.Encoded} for the fields retained at each fresh sign-in step
 * @category models
 */
export const State = S.TaggedUnion({
  Closed: {},
  Asking: { ...choices, problem },
  Sending: choices,
  Checking: choices,
  Challenge: { ...challenge, problem },
  Verifying: challenge,
  Recovery: choices,
  Restoring: { ...choices, close: S.Boolean }
}).pipe($I.annotate("FreshSignInState", { description: "Where a fresh sign-in stands" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * The encoded prompt stages.
   * @see {@link State} for the schema that checks the fields retained at each fresh sign-in step
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Closed" }
    | {
        readonly _tag: "Asking"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
        readonly problem: FreshSignInProblem.Encoded | null
      }
    | {
        readonly _tag: "Sending"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
      }
    | {
        readonly _tag: "Checking"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
      }
    | {
        readonly _tag: "Challenge"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
        readonly methods: ReadonlyArray<SecondFactorMethod.Encoded>
        readonly proof: SecondFactorProof.Encoded
        readonly problem: FreshSignInProblem.Encoded | null
      }
    | {
        readonly _tag: "Verifying"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
        readonly methods: ReadonlyArray<SecondFactorMethod.Encoded>
        readonly proof: SecondFactorProof.Encoded
      }
    | {
        readonly _tag: "Recovery"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
      }
    | {
        readonly _tag: "Restoring"
        readonly way: FreshWay.Encoded
        readonly passkeyAvailable: boolean
        readonly emailCodeAvailable: boolean
        readonly close: boolean
      }
}

/**
 * What the server or the person says to the fresh sign-in
 *
 * @see {@link Message.Encoded} for the events that advance or cancel a fresh sign-in
 * @category models
 */
export const Message = S.TaggedUnion({
  Needed: { passkeyAvailable, emailCodeAvailable },
  WayChosen: { way: FreshWay },
  PasswordGiven: { password: secret },
  PasskeyChosen: {},
  EmailCodeGiven: { code: secret },
  EmailSent: {},
  EmailRequested: {},
  SecondFactorAsked: { methods },
  ProofChosen: { proof: SecondFactorProof },
  CodeGiven: { code: secret },
  Refused: { problem: FreshSignInProblem },
  Accepted: {},
  StartAgain: {},
  Closed: {},
  AccountSwitched: {},
  Restored: {},
  RestoreFailed: {}
}).pipe($I.annotate("FreshSignInMessage", { description: "What the server or the person says to the fresh sign-in" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The encoded prompt messages.
   * @see {@link Message} for the schema that checks the events that advance or cancel a fresh sign-in
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Needed"; readonly passkeyAvailable: boolean; readonly emailCodeAvailable: boolean }
    | { readonly _tag: "WayChosen"; readonly way: FreshWay.Encoded }
    | { readonly _tag: "PasswordGiven"; readonly password: Redacted.Redacted<string> }
    | { readonly _tag: "PasskeyChosen" }
    | { readonly _tag: "EmailCodeGiven"; readonly code: Redacted.Redacted<string> }
    | { readonly _tag: "EmailSent" }
    | { readonly _tag: "EmailRequested" }
    | { readonly _tag: "SecondFactorAsked"; readonly methods: ReadonlyArray<SecondFactorMethod.Encoded> }
    | { readonly _tag: "ProofChosen"; readonly proof: SecondFactorProof.Encoded }
    | { readonly _tag: "CodeGiven"; readonly code: Redacted.Redacted<string> }
    | { readonly _tag: "Refused"; readonly problem: FreshSignInProblem.Encoded }
    | { readonly _tag: "Accepted" }
    | { readonly _tag: "StartAgain" }
    | { readonly _tag: "Closed" }
    | { readonly _tag: "AccountSwitched" }
    | { readonly _tag: "Restored" }
    | { readonly _tag: "RestoreFailed" }
}

/**
 * Work the fresh sign-in asks for once its new state is shown
 *
 * @see {@link Intent.Encoded} for the operations requested by the fresh sign-in dialog
 * @category models
 */
export const Intent = S.TaggedUnion({
  CheckPassword: { password: secret },
  CheckPasskey: {},
  CheckEmailCode: { code: secret },
  SendEmail: {},
  Verify: { proof: SecondFactorProof, code: secret },
  Restore: {},
  Resume: { again: S.Boolean }
}).pipe(
  $I.annotate("FreshSignInIntent", { description: "Work the fresh sign-in asks for once its new state is shown" })
)
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * The encoded work for the prompt.
   * @see {@link Intent} for the schema that checks the operations requested by the fresh sign-in dialog
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "CheckPassword"; readonly password: Redacted.Redacted<string> }
    | { readonly _tag: "CheckPasskey" }
    | { readonly _tag: "CheckEmailCode"; readonly code: Redacted.Redacted<string> }
    | { readonly _tag: "SendEmail" }
    | { readonly _tag: "Verify"; readonly proof: SecondFactorProof.Encoded; readonly code: Redacted.Redacted<string> }
    | { readonly _tag: "Restore" }
    | { readonly _tag: "Resume"; readonly again: boolean }
}

/**
 * No fresh sign-in is asked until {@link update} receives the server's `Needed` message.
 * @category constants
 */
export const initial: State = State.cases.Closed.make({})

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

const stay = (state: State): Stepped => ({ state, intents: [] })
const resume = (again: boolean): Stepped => ({ state: initial, intents: [Intent.cases.Resume.make({ again })] })

const choicesOf = ({ way, passkeyAvailable, emailCodeAvailable }: Exclude<State, { readonly _tag: "Closed" }>) => ({
  way,
  passkeyAvailable,
  emailCodeAvailable
})

const canRestore = State.isAnyOf(["Challenge", "Recovery"])
const wasConfirming = State.isAnyOf(["Checking", "Verifying", "Restoring"])

const restore = (input: {
  readonly way: FreshWay
  readonly passkeyAvailable: boolean
  readonly emailCodeAvailable: boolean
  readonly close: boolean
}) => ({
  state: State.cases.Restoring.make(input),
  intents: [Intent.cases.Restore.make({})]
})

/**
 * The next {@link State} of the fresh sign-in and the {@link Intent} values requested in response to a {@link Message}.
 * @category combinators
 */
export const update: {
  /**
   * Data-last: supply the message in a pipe.
   *
   * **Example** (The server asks for a fresh sign-in)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"
   *
   * const needed = FreshSignInState.Message.cases.Needed.make({ passkeyAvailable: false, emailCodeAvailable: true })
   * pipe(FreshSignInState.initial, FreshSignInState.update(needed)).state._tag // => "Asking"
   * ```
   */
  (message: Message): (state: State) => Stepped
  /**
   * Data-first: supply the state and the message together.
   *
   * **Example** (Closing the prompt fails the waiting action)
   *
   * ```ts
   * import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"
   *
   * const needed = FreshSignInState.Message.cases.Needed.make({ passkeyAvailable: false, emailCodeAvailable: true })
   * const open = FreshSignInState.update(FreshSignInState.initial, needed).state
   * const next = FreshSignInState.update(open, FreshSignInState.Message.cases.Closed.make({}))
   * next.state._tag // => "Closed"
   * next.intents[0]?._tag // => "Resume"
   * ```
   */
  (state: State, message: Message): Stepped
} = dual(2, (state: State, message: Message): Stepped =>
  Message.match(message, {
    Needed: ({ passkeyAvailable, emailCodeAvailable }) =>
      State.guards.Closed(state)
        ? stay(
            State.cases.Asking.make({
              way: FreshWay.Enum.Password,
              passkeyAvailable,
              emailCodeAvailable,
              problem: O.none()
            })
          )
        : stay(state),
    WayChosen: ({ way }) =>
      State.guards.Asking(state) && (FreshWay.is.Password(way) || (FreshWay.is.Passkey(way) && state.passkeyAvailable))
        ? stay(
            State.cases.Asking.make({
              way,
              passkeyAvailable: state.passkeyAvailable,
              emailCodeAvailable: state.emailCodeAvailable,
              problem: O.none()
            })
          )
        : stay(state),
    EmailRequested: () =>
      State.guards.Asking(state) && state.emailCodeAvailable
        ? {
            state: State.cases.Sending.make(choicesOf(state)),
            intents: [Intent.cases.SendEmail.make({})]
          }
        : stay(state),
    EmailSent: () =>
      State.guards.Sending(state)
        ? stay(
            State.cases.Asking.make({
              way: FreshWay.Enum.EmailCode,
              passkeyAvailable: state.passkeyAvailable,
              emailCodeAvailable: state.emailCodeAvailable,
              problem: O.none()
            })
          )
        : stay(state),
    EmailCodeGiven: ({ code }) =>
      State.guards.Asking(state) && FreshWay.is.EmailCode(state.way) && state.emailCodeAvailable
        ? {
            state: State.cases.Checking.make(choicesOf(state)),
            intents: [Intent.cases.CheckEmailCode.make({ code })]
          }
        : stay(state),
    PasswordGiven: ({ password }) =>
      State.guards.Asking(state) && FreshWay.is.Password(state.way)
        ? {
            state: State.cases.Checking.make(choicesOf(state)),
            intents: [Intent.cases.CheckPassword.make({ password })]
          }
        : stay(state),
    PasskeyChosen: () =>
      State.guards.Asking(state) && FreshWay.is.Passkey(state.way)
        ? {
            state: State.cases.Checking.make(choicesOf(state)),
            intents: [Intent.cases.CheckPasskey.make({})]
          }
        : stay(state),
    SecondFactorAsked: ({ methods }) =>
      State.guards.Checking(state)
        ? stay(
            State.cases.Challenge.make({
              ...choicesOf(state),
              methods,
              proof: A.contains(methods, SecondFactorMethod.Enum.totp)
                ? SecondFactorProof.Enum.Authenticator
                : SecondFactorProof.Enum.RecoveryCode,
              problem: O.none()
            })
          )
        : stay(state),
    ProofChosen: ({ proof }) =>
      State.guards.Challenge(state) &&
      (SecondFactorProof.is.RecoveryCode(proof) || A.contains(state.methods, SecondFactorMethod.Enum.totp))
        ? stay(
            State.cases.Challenge.make({
              ...choicesOf(state),
              methods: state.methods,
              proof,
              problem: O.none()
            })
          )
        : stay(state),
    CodeGiven: ({ code }) =>
      State.guards.Challenge(state)
        ? {
            state: State.cases.Verifying.make({
              ...choicesOf(state),
              methods: state.methods,
              proof: state.proof
            }),
            intents: [Intent.cases.Verify.make({ proof: state.proof, code })]
          }
        : stay(state),
    Refused: ({ problem }) =>
      State.guards.Checking(state) || State.guards.Sending(state)
        ? stay(
            State.cases.Asking.make({
              ...choicesOf(state),
              problem: O.some(problem)
            })
          )
        : State.guards.Verifying(state)
          ? stay(
              State.cases.Challenge.make({
                ...choicesOf(state),
                methods: state.methods,
                proof: state.proof,
                problem: O.some(problem)
              })
            )
          : stay(state),
    Accepted: () => (State.guards.Checking(state) || State.guards.Verifying(state) ? resume(true) : stay(state)),
    StartAgain: () =>
      canRestore(state)
        ? restore({
            ...choicesOf(state),
            close: false
          })
        : stay(state),
    Closed: () =>
      canRestore(state)
        ? restore({
            ...choicesOf(state),
            close: true
          })
        : State.guards.Asking(state)
          ? resume(false)
          : stay(state),
    AccountSwitched: () => (State.guards.Restoring(state) ? resume(false) : stay(state)),
    Restored: () =>
      State.guards.Restoring(state)
        ? state.close
          ? resume(false)
          : stay(
              State.cases.Asking.make({
                ...choicesOf(state),
                problem: O.none()
              })
            )
        : stay(state),
    RestoreFailed: () => (wasConfirming(state) ? stay(State.cases.Recovery.make(choicesOf(state))) : stay(state))
  })
)
