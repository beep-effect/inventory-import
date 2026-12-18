/**
 * Where the sign-in card's second factor stands ({@link State}): the password form, the second factor asked after
 * a correct password, and its check. The one thing a reader must not break: a second factor is a step inside the
 * card, never a signed-in page; {@link update} requests a session refresh only once the server has accepted the
 * proof.
 *
 * **Details**
 *
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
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
import { CodeStepProblem } from "./CodeStepProblem.catalog.ts"

const Methods = S.Array(SecondFactorMethod).annotateKey({ description: "The second factors the account has" })
const Trust = S.Boolean.annotateKey({ description: "Whether the person asked this browser to be trusted" })
const Secret = S.Redacted(S.String)

/**
 * Where the sign-in card's second factor stands
 *
 * @see {@link State.Encoded} for the fields held by each view of the sign-in card
 * @category models
 */
export const State = S.TaggedUnion({
  Credentials: {},
  Proving: {
    methods: Methods,
    proof: SecondFactorProof,
    trust: Trust,
    problem: S.OptionFromNullOr(CodeStepProblem).annotateKey({
      description: "The last refusal's message case; none before one"
    })
  },
  Checking: { methods: Methods, proof: SecondFactorProof, trust: Trust }
}).pipe($I.annotate("SignInState", { description: "Where the sign-in card's second factor stands" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * The password form is shown; no second factor was asked.
   *
   * @category models
   */
  export type Credentials = Extract<State, { readonly _tag: "Credentials" }>
  /**
   * The credentials case carries nothing.
   *
   * @category models
   */
  export namespace Credentials {
    /**
     * The encoded credentials case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Credentials"
    }
  }
  /**
   * A second factor is asked and the person types it.
   *
   * @category models
   */
  export type Proving = Extract<State, { readonly _tag: "Proving" }>
  /**
   * The proving case names the available methods ({@link SecondFactorMethod}), the chosen {@link SecondFactorProof},
   * trust and the last refusal ({@link CodeStepProblem}).
   *
   * @category models
   */
  export namespace Proving {
    /**
     * The encoded proving case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Proving"
      readonly methods: ReadonlyArray<SecondFactorMethod.Encoded>
      readonly proof: SecondFactorProof.Encoded
      readonly trust: boolean
      readonly problem: CodeStepProblem.Encoded | null
    }
  }
  /**
   * The typed proof is being checked.
   *
   * @category models
   */
  export type Checking = Extract<State, { readonly _tag: "Checking" }>
  /**
   * The checking case keeps the available methods ({@link SecondFactorMethod}), the chosen {@link SecondFactorProof}
   * and trust.
   *
   * @category models
   */
  export namespace Checking {
    /**
     * The encoded checking case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Checking"
      readonly methods: ReadonlyArray<SecondFactorMethod.Encoded>
      readonly proof: SecondFactorProof.Encoded
      readonly trust: boolean
    }
  }
  /**
   * Every encoded case of the sign-in card's second factor.
   *
   * @see {@link State} for the schema that checks the fields held by each view of the sign-in card
   * @category models
   */
  export type Encoded = Credentials.Encoded | Proving.Encoded | Checking.Encoded
}

/**
 * What the server or the person says to the sign-in card
 *
 * **Details**
 *
 * {@link update} handles the choice of proof, submission, refusal, acceptance and restart.
 *
 * @see {@link Message.Encoded} for the encoded events that move the sign-in card between steps
 * @category models
 */
export const Message = S.TaggedUnion({
  SecondFactorAsked: { methods: Methods },
  ProofChosen: { proof: SecondFactorProof },
  TrustChosen: { trust: Trust },
  Submit: { code: Secret },
  Refused: { problem: CodeStepProblem },
  Accepted: {},
  Restart: {}
}).pipe($I.annotate("SignInMessage", { description: "What the server or the person says to the sign-in card" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * A correct password asked for a second factor.
   *
   * @category models
   */
  export type SecondFactorAsked = Extract<Message, { readonly _tag: "SecondFactorAsked" }>
  /**
   * The ways the account has, each a {@link SecondFactorMethod}.
   *
   * @category models
   */
  export namespace SecondFactorAsked {
    /**
     * The encoded secondFactorAsked case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SecondFactorAsked"
      readonly methods: ReadonlyArray<SecondFactorMethod.Encoded>
    }
  }
  /**
   * The person chose what to type.
   *
   * @category models
   */
  export type ProofChosen = Extract<Message, { readonly _tag: "ProofChosen" }>
  /**
   * The proof chosen, a {@link SecondFactorProof}.
   *
   * @category models
   */
  export namespace ProofChosen {
    /**
     * The encoded proofChosen case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ProofChosen"
      readonly proof: SecondFactorProof.Encoded
    }
  }
  /**
   * The person chose whether to trust this browser.
   *
   * @category models
   */
  export type TrustChosen = Extract<Message, { readonly _tag: "TrustChosen" }>
  /**
   * Whether to trust it.
   *
   * @category models
   */
  export namespace TrustChosen {
    /**
     * The encoded trustChosen case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TrustChosen"
      readonly trust: boolean
    }
  }
  /**
   * The person entered the proof.
   *
   * @category models
   */
  export type Submit = Extract<Message, { readonly _tag: "Submit" }>
  /**
   * The code or recovery code.
   *
   * @category models
   */
  export namespace Submit {
    /**
     * The encoded submit case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Submit"
      readonly code: Redacted.Redacted<string>
    }
  }
  /**
   * The server refused the proof.
   *
   * @category models
   */
  export type Refused = Extract<Message, { readonly _tag: "Refused" }>
  /**
   * The {@link CodeStepProblem} that determines the refusal's sentence.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The encoded refused case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: CodeStepProblem.Encoded
    }
  }
  /**
   * The proof was right.
   *
   * @category models
   */
  export type Accepted = Extract<Message, { readonly _tag: "Accepted" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace Accepted {
    /**
     * The encoded accepted case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Accepted"
    }
  }
  /**
   * The person went back to the password form.
   *
   * @category models
   */
  export type Restart = Extract<Message, { readonly _tag: "Restart" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace Restart {
    /**
     * The encoded restart case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Restart"
    }
  }
  /**
   * Every encoded message to the sign-in card.
   *
   * @see {@link Message} for the schema that checks events sent to the sign-in card
   * @category models
   */
  export type Encoded =
    | SecondFactorAsked.Encoded
    | ProofChosen.Encoded
    | TrustChosen.Encoded
    | Submit.Encoded
    | Refused.Encoded
    | Accepted.Encoded
    | Restart.Encoded
}

/**
 * Work the sign-in card asks for once its new state is shown
 *
 * @see {@link Intent.Encoded} for the operations requested by the sign-in card
 * @category models
 */
export const Intent = S.TaggedUnion({
  ShowSecondFactor: {},
  ShowPassword: {},
  Verify: { proof: SecondFactorProof, code: Secret, trust: Trust },
  RefreshSession: {}
}).pipe($I.annotate("SignInIntent", { description: "Work the sign-in card asks for once its new state is shown" }))
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * Show the second-factor view.
   *
   * @category models
   */
  export type ShowSecondFactor = Extract<Intent, { readonly _tag: "ShowSecondFactor" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace ShowSecondFactor {
    /**
     * The encoded showSecondFactor case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ShowSecondFactor"
    }
  }
  /**
   * Show the password form.
   *
   * @category models
   */
  export type ShowPassword = Extract<Intent, { readonly _tag: "ShowPassword" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace ShowPassword {
    /**
     * The encoded showPassword case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ShowPassword"
    }
  }
  /**
   * Check the proof with the server.
   *
   * @category models
   */
  export type Verify = Extract<Intent, { readonly _tag: "Verify" }>
  /**
   * The chosen {@link SecondFactorProof}, the code and whether to trust this browser.
   *
   * @category models
   */
  export namespace Verify {
    /**
     * The encoded verify case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Verify"
      readonly proof: SecondFactorProof.Encoded
      readonly code: Redacted.Redacted<string>
      readonly trust: boolean
    }
  }
  /**
   * Ask who is signed in, so the page follows.
   *
   * @category models
   */
  export type RefreshSession = Extract<Intent, { readonly _tag: "RefreshSession" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace RefreshSession {
    /**
     * The encoded refreshSession case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RefreshSession"
    }
  }
  /**
   * Every encoded intent of the sign-in card.
   *
   * @see {@link Intent} for the schema that checks the operations requested by the sign-in card
   * @category models
   */
  export type Encoded = ShowSecondFactor.Encoded | ShowPassword.Encoded | Verify.Encoded | RefreshSession.Encoded
}

/**
 * The card starts at the password form in {@link State.Credentials}.
 *
 * @category constants
 */
export const initial: State = State.cases.Credentials.make({})

/**
 * When the second-factor page opens directly, the card assumes {@link State.Proving} for the first message.
 * The page missed the server's list of methods, so it assumes the authenticator this app enrols.
 *
 * @category constants
 */
export const assumed: State.Proving = State.cases.Proving.make({
  methods: [SecondFactorMethod.Enum.totp],
  proof: SecondFactorProof.Enum.Authenticator,
  trust: false,
  problem: O.none()
})

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

const stay = (state: State): Stepped => ({ state, intents: [] })

/** The step a message to the second factor acts on: {@link assumed} on a page opened at its address. */
const provingOf = (state: State): O.Option<State.Proving> =>
  State.match(state, {
    Credentials: () => O.some(assumed),
    Proving: (proving) => O.some(proving),
    Checking: () => O.none()
  })

/**
 * True when the account can use a recovery code: recovery codes come with an authenticator, identified by the
 * `totp` case of {@link SecondFactorMethod}.
 *
 * @category predicates
 */
export const offersRecovery = (state: State.Proving | State.Checking): boolean =>
  A.contains(state.methods, SecondFactorMethod.Enum.totp)

/**
 * The next {@link State} of the sign-in card and the work it asks for as {@link Intent} values.
 * A {@link Message} the state has no use for leaves it unchanged.
 *
 * @category combinators
 */
export const update: {
  /**
   * Data-last: supply the message in a pipe.
   *
   * **Example** (A correct password asks for the authenticator)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as SignInState from "@inventory/access-web/SignIn/SignIn.state"
   *
   * const asked = SignInState.Message.cases.SecondFactorAsked.make({ methods: ["totp"] })
   * const next = pipe(SignInState.initial, SignInState.update(asked))
   * next.state._tag // => "Proving"
   * next.intents[0]?._tag // => "ShowSecondFactor"
   * ```
   */
  (message: Message): (state: State) => Stepped
  /**
   * Data-first: supply the state and the message together.
   *
   * **Example** (Going back to the password form)
   *
   * ```ts
   * import * as SignInState from "@inventory/access-web/SignIn/SignIn.state"
   *
   * const next = SignInState.update(SignInState.assumed, SignInState.Message.cases.Restart.make({}))
   * next.state._tag // => "Credentials"
   * next.intents[0]?._tag // => "ShowPassword"
   * ```
   */
  (state: State, message: Message): Stepped
} = dual(2, (state: State, message: Message): Stepped =>
  Message.match(message, {
    SecondFactorAsked: ({ methods }) => ({
      state: State.cases.Proving.make({
        methods,
        proof: SecondFactorProof.Enum.Authenticator,
        trust: false,
        problem: O.none()
      }),
      intents: [Intent.cases.ShowSecondFactor.make({})]
    }),
    ProofChosen: ({ proof }) =>
      O.match(provingOf(state), {
        onNone: () => stay(state),
        onSome: (proving) =>
          offersRecovery(proving)
            ? stay(
                State.cases.Proving.make({ methods: proving.methods, proof, trust: proving.trust, problem: O.none() })
              )
            : stay(state)
      }),
    TrustChosen: ({ trust }) =>
      O.match(provingOf(state), {
        onNone: () => stay(state),
        onSome: (proving) =>
          stay(
            State.cases.Proving.make({
              methods: proving.methods,
              proof: proving.proof,
              trust,
              problem: proving.problem
            })
          )
      }),
    Submit: ({ code }) =>
      O.match(provingOf(state), {
        onNone: () => stay(state),
        onSome: (proving) => {
          if (!offersRecovery(proving)) return stay(state)
          const { methods, proof, trust } = proving
          return {
            state: State.cases.Checking.make({ methods, proof, trust }),
            intents: [
              Intent.cases.Verify.make({ proof, code, trust: SecondFactorProof.is.Authenticator(proof) && trust })
            ]
          }
        }
      }),
    Refused: ({ problem }) =>
      State.guards.Checking(state)
        ? stay(
            State.cases.Proving.make({
              methods: state.methods,
              proof: state.proof,
              trust: state.trust,
              problem: O.some(problem)
            })
          )
        : stay(state),
    Accepted: () =>
      State.guards.Checking(state) ? { state: initial, intents: [Intent.cases.RefreshSession.make({})] } : stay(state),
    Restart: () =>
      State.guards.Checking(state) ? stay(state) : { state: initial, intents: [Intent.cases.ShowPassword.make({})] }
  })
)
