/**
 * Each emailed-code step has a {@link State}. It asks for an address ({@link State.Asking}), sends the code
 * ({@link State.Sending}), waits for input ({@link State.Entering}), checks the code ({@link State.Checking})
 * and finishes on success ({@link State.Done}). Sign-in, password resets, address verification and both halves
 * of an address change share this flow. {@link update} keeps the typed address when the person goes back or
 * the server refuses a send or a code, so the person can retry without typing the address again.
 *
 * **Details**
 *
 * decision: 2026-12-16-flows-the-port-rewrites-become-state-machines
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { CodeStepProblem } from "./CodeStepProblem.catalog.ts"

const Address = S.Redacted(S.String).annotate({ description: "The address the code goes to, as the person typed it" })
const Problem = S.OptionFromNullOr(CodeStepProblem).annotateKey({
  description: "What went wrong with the last send or code, as a message case; none when nothing did"
})
const Wait = S.Int.annotateKey({ description: "Seconds before another code may be sent; 0 when one may be sent now" })

/**
 * Where one emailed-code step stands
 *
 * @see {@link State.Encoded} for the fields retained while waiting for an emailed code
 * @category models
 */
export const State = S.TaggedUnion({
  /** The address is being typed; a refused send comes back here with the address kept. */
  Asking: {
    address: S.OptionFromNullOr(Address).annotateKey({ description: "The address typed before, kept for the box" }),
    problem: Problem,
    wait: Wait
  },
  /** The code is on its way. `again` is true when it was sent from the code box, so a refusal goes back there. */
  Sending: { address: Address, again: S.Boolean, wait: Wait },
  /** The code was sent; the person types it. */
  Entering: {
    address: Address,
    problem: Problem,
    codeWrong: S.Boolean.annotateKey({ description: "True when the problem is the typed code's, not a send's" }),
    wait: Wait
  },
  /** The typed code is being checked. */
  Checking: { address: Address, wait: Wait },
  /** The code was right and its action done. */
  Done: { address: Address }
}).pipe($I.annotate("CodeStepState", { description: "Where one emailed-code step stands" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * The step starts here with {@link initial}. {@link update} keeps the address when {@link Message.Back}
   * or a first-send {@link Message.SendRefused} returns the person to the address box.
   *
   * @category models
   */
  export type Asking = Extract<State, { readonly _tag: "Asking" }>
  /**
   * The asking case keeps the address typed before, the last {@link CodeStepProblem} and the wait.
   *
   * @category models
   */
  export namespace Asking {
    /**
     * In the encoded form of {@link State.Asking}, a missing address or problem is null.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Asking"
      readonly address: Redacted.Redacted<string> | null
      readonly problem: CodeStepProblem.Encoded | null
      readonly wait: number
    }
  }
  /**
   * The code is on its way. When the wait is over, {@link update} handles {@link Message.Send} by entering
   * this state and issuing {@link Intent.SendCode}. It leaves this state on {@link Message.Sent}
   * or {@link Message.SendRefused}.
   *
   * @category models
   */
  export type Sending = Extract<State, { readonly _tag: "Sending" }>
  /**
   * The sending case names the address and whether the send came from the code box ({@link State.Entering}).
   *
   * @category models
   */
  export namespace Sending {
    /**
     * In the encoded form of {@link State.Sending}, `again` is true when the person requested a resend from the code box.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Sending"
      readonly address: Redacted.Redacted<string>
      readonly again: boolean
      readonly wait: number
    }
  }
  /**
   * The person types the code. {@link update} first enters this state on {@link Message.Sent}.
   * It returns here after {@link Message.Refused} or when {@link Message.SendRefused} reports a failed resend.
   * {@link Message.Submit} moves to {@link State.Checking}.
   *
   * @category models
   */
  export type Entering = Extract<State, { readonly _tag: "Entering" }>
  /**
   * The entering case names the address said back and the last {@link CodeStepProblem}.
   *
   * @category models
   */
  export namespace Entering {
    /**
     * In the encoded form of {@link State.Entering}, `problem` holds a {@link CodeStepProblem.Encoded} tag
     * or `null` when there is no problem.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Entering"
      readonly address: Redacted.Redacted<string>
      readonly problem: CodeStepProblem.Encoded | null
      readonly codeWrong: boolean
      readonly wait: number
    }
  }
  /**
   * On {@link Message.Submit}, {@link update} requests {@link Intent.CheckCode}. The step waits here for
   * {@link Message.Accepted} or {@link Message.Refused}.
   *
   * @category models
   */
  export type Checking = Extract<State, { readonly _tag: "Checking" }>
  /**
   * The checking case names the address the code was sent to.
   *
   * @category models
   */
  export namespace Checking {
    /**
     * The encoded form of {@link State.Checking} retains the address and the remaining wait.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Checking"
      readonly address: Redacted.Redacted<string>
      readonly wait: number
    }
  }
  /**
   * {@link update} finishes the step on {@link Message.Accepted}. {@link Message.Back} returns to
   * {@link State.Asking} with the address intact.
   *
   * @category models
   */
  export type Done = Extract<State, { readonly _tag: "Done" }>
  /**
   * The done case names the address the code was sent to.
   *
   * @category models
   */
  export namespace Done {
    /**
     * The encoded form of {@link State.Done} keeps the address but drops the wait.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Done"
      readonly address: Redacted.Redacted<string>
    }
  }
  /**
   * Every encoded case of a code step.
   *
   * @see {@link State} for the schema that checks the fields retained while waiting for an emailed code
   * @category models
   */
  export type Encoded = Asking.Encoded | Sending.Encoded | Entering.Encoded | Checking.Encoded | Done.Encoded
}

const Secret = S.Redacted(S.String)

/**
 * What the person, the server or the clock says to a code step
 *
 * @see {@link Message.Encoded} for the events from the code form and its countdown
 * @category models
 */
export const Message = S.TaggedUnion({
  /** Send a code to this address: from the address box, or Send another from the code box. */
  Send: { address: Address },
  /** The server took the send. */
  Sent: {},
  /** The server refused the send; `wait` is its X-Retry-After, 0 without one. */
  SendRefused: { problem: CodeStepProblem, wait: Wait },
  /** The person entered the code, with the step's second box (a new password, a new address) where it has one. */
  Submit: {
    code: Secret,
    second: S.OptionFromNullOr(Secret).annotateKey({ description: "The step's second box, where it has one" })
  },
  /** The server refused the code. */
  Refused: { problem: CodeStepProblem, wait: Wait },
  /** The code was right. */
  Accepted: {},
  /** A second passed. */
  Tick: {},
  /** Use another address: back to the address box with the address kept. */
  Back: {}
}).pipe($I.annotate("CodeStepMessage", { description: "What the person, the server or the clock says to a code step" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * Send a code to an address. Only when the wait is zero does {@link update} move from {@link State.Asking}
   * or {@link State.Entering} to {@link State.Sending} and request {@link Intent.SendCode}.
   *
   * @category models
   */
  export type Send = Extract<Message, { readonly _tag: "Send" }>
  /**
   * The send message names the address.
   *
   * @category models
   */
  export namespace Send {
    /**
     * The encoded form of {@link Message.Send} carries the address to send the code to.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Send"
      readonly address: Redacted.Redacted<string>
    }
  }
  /**
   * The server accepted the send. {@link update} moves from {@link State.Sending} to {@link State.Entering}.
   *
   * @category models
   */
  export type Sent = Extract<Message, { readonly _tag: "Sent" }>
  /**
   * The sent message carries nothing.
   *
   * @category models
   */
  export namespace Sent {
    /**
     * The encoded form of {@link Message.Sent} contains only the `Sent` tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Sent"
    }
  }
  /**
   * The server refused the send. {@link update} keeps the address and returns from {@link State.Sending}
   * to {@link State.Entering} for a resend or {@link State.Asking} for the first send.
   * If the server specifies a positive wait, the step also requests {@link Intent.CountDown}.
   *
   * @category models
   */
  export type SendRefused = Extract<Message, { readonly _tag: "SendRefused" }>
  /**
   * The refused send carries its {@link CodeStepProblem} and the wait.
   *
   * @category models
   */
  export namespace SendRefused {
    /**
     * The encoded form of {@link Message.SendRefused} identifies the refusal with a {@link CodeStepProblem.Encoded} tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SendRefused"
      readonly problem: CodeStepProblem.Encoded
      readonly wait: number
    }
  }
  /**
   * The person entered the code. {@link update} moves from {@link State.Entering} to {@link State.Checking}
   * and requests {@link Intent.CheckCode}.
   *
   * @category models
   */
  export type Submit = Extract<Message, { readonly _tag: "Submit" }>
  /**
   * The submit message carries the code and the step's second box.
   *
   * @category models
   */
  export namespace Submit {
    /**
     * The encoded {@link Message.Submit}. A missing second box is encoded as `null`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Submit"
      readonly code: Redacted.Redacted<string>
      readonly second: Redacted.Redacted<string> | null
    }
  }
  /**
   * The server refused the code. {@link update} returns from {@link State.Checking} to
   * {@link State.Entering} and keeps the address.
   * The step keeps the longer of the remaining wait and the wait the server specifies.
   * If the server specifies a positive wait, the step also requests {@link Intent.CountDown}.
   *
   * @category models
   */
  export type Refused = Extract<Message, { readonly _tag: "Refused" }>
  /**
   * The refused code carries its {@link CodeStepProblem} and the wait.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The encoded form of {@link Message.Refused} identifies the refusal with a {@link CodeStepProblem.Encoded} tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: CodeStepProblem.Encoded
      readonly wait: number
    }
  }
  /**
   * The code was right. {@link update} moves from {@link State.Checking} to {@link State.Done}.
   *
   * @category models
   */
  export type Accepted = Extract<Message, { readonly _tag: "Accepted" }>
  /**
   * The accepted message carries nothing.
   *
   * @category models
   */
  export namespace Accepted {
    /**
     * The encoded form of {@link Message.Accepted} contains only the `Accepted` tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Accepted"
    }
  }
  /**
   * Each tick of the {@link Intent.CountDown} timer marks one second of the wait.
   * {@link update} subtracts one second unless the wait is zero or the step is done.
   * {@link waitOf} returns the remaining seconds.
   *
   * @category models
   */
  export type Tick = Extract<Message, { readonly _tag: "Tick" }>
  /**
   * The tick carries nothing.
   *
   * @category models
   */
  export namespace Tick {
    /**
     * The encoded form of {@link Message.Tick} contains only the `Tick` tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Tick"
    }
  }
  /**
   * {@link update} returns from {@link State.Entering} or {@link State.Done} to {@link State.Asking}
   * and keeps the address in the box.
   *
   * @category models
   */
  export type Back = Extract<Message, { readonly _tag: "Back" }>
  /**
   * The back message carries nothing.
   *
   * @category models
   */
  export namespace Back {
    /**
     * The encoded form of {@link Message.Back} contains only the `Back` tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Back"
    }
  }
  /**
   * Every encoded message to a code step.
   *
   * @see {@link Message} for the schema that checks the events from the code form and its countdown
   * @category models
   */
  export type Encoded =
    | Send.Encoded
    | Sent.Encoded
    | SendRefused.Encoded
    | Submit.Encoded
    | Refused.Encoded
    | Accepted.Encoded
    | Tick.Encoded
    | Back.Encoded
}

/**
 * Work a code step asks for once its new state is shown
 *
 * @see {@link Intent.Encoded} for the operations that send or redeem an emailed code
 * @category models
 */
export const Intent = S.TaggedUnion({
  /** Ask the server to send a code to the address. */
  SendCode: { address: Address },
  /** Ask the server to check the code, with the step's second box. */
  CheckCode: { address: Address, code: Secret, second: Message.cases.Submit.fields.second },
  /** Count the wait down, a second at a time. */
  CountDown: {}
}).pipe($I.annotate("CodeStepIntent", { description: "Work a code step asks for once its new state is shown" }))
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * Send a code. The result is {@link Message.Sent} or {@link Message.SendRefused}.
   *
   * @category models
   */
  export type SendCode = Extract<Intent, { readonly _tag: "SendCode" }>
  /**
   * The send names the address.
   *
   * @category models
   */
  export namespace SendCode {
    /**
     * The encoded form of {@link Intent.SendCode} carries the address to send the code to.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SendCode"
      readonly address: Redacted.Redacted<string>
    }
  }
  /**
   * Check a code. The result is {@link Message.Accepted} or {@link Message.Refused}.
   *
   * @category models
   */
  export type CheckCode = Extract<Intent, { readonly _tag: "CheckCode" }>
  /**
   * The check names the address held by the step and the code and second box from {@link Message.Submit}.
   *
   * @category models
   */
  export namespace CheckCode {
    /**
     * The encoded {@link Intent.CheckCode} uses `null` for a missing second box, just like {@link Message.Submit.Encoded}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckCode"
      readonly address: Redacted.Redacted<string>
      readonly code: Redacted.Redacted<string>
      readonly second: Redacted.Redacted<string> | null
    }
  }
  /**
   * Count down the wait by sending a {@link Message.Tick} each second.
   *
   * @category models
   */
  export type CountDown = Extract<Intent, { readonly _tag: "CountDown" }>
  /**
   * The count-down carries nothing.
   *
   * @category models
   */
  export namespace CountDown {
    /**
     * The encoded form of {@link Intent.CountDown} contains only the `CountDown` tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CountDown"
    }
  }
  /**
   * Every encoded intent of a code step.
   *
   * @see {@link Intent} for the schema that checks the operations that send or redeem an emailed code
   * @category models
   */
  export type Encoded = SendCode.Encoded | CheckCode.Encoded | CountDown.Encoded
}

/**
 * A code step starts in {@link State.Asking} with an empty address box, free to send.
 *
 * @category constants
 */
export const initial: State = State.cases.Asking.make({ address: O.none(), problem: O.none(), wait: 0 })

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

const stay = (state: State): Stepped => ({ state, intents: [] })

/** Start the count-down when the server asked for a wait. */
const counting = ({ state, wait }: { readonly state: State; readonly wait: number }): Stepped => ({
  state,
  intents: wait > 0 ? [Intent.cases.CountDown.make({})] : []
})

/**
 * Seconds before another code may be sent. Returns 0 in {@link State.Done}.
 *
 * @category getters
 */
export const waitOf = (state: State): number => (State.guards.Done(state) ? 0 : state.wait)

/** The state with a second less to wait. */
const tick = (state: State): State =>
  State.guards.Done(state) || state.wait === 0 ? state : { ...state, wait: state.wait - 1 }

/**
 * Returns the next state of a code step and the work it requests as {@link Intent} values.
 * The step ignores {@link Message.Send} while the wait runs, {@link Message.Submit} while a code is being checked,
 * and late replies in the address box after {@link Message.Back}. Ignored messages leave the state unchanged
 * and request no work.
 *
 * @category combinators
 */
export const update: {
  /**
   * Data-last: supply the message in a pipe.
   *
   * **Example** (Sending a code from the address box)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Redacted from "effect/Redacted"
   * import * as CodeStepState from "@inventory/access-web/SignIn/CodeStep.state"
   *
   * const send = CodeStepState.Message.cases.Send.make({ address: Redacted.make("dana@example.com") })
   * const next = pipe(CodeStepState.initial, CodeStepState.update(send))
   * next.state._tag // => "Sending"
   * next.intents[0]?._tag // => "SendCode"
   * ```
   */
  (message: Message): (state: State) => Stepped
  /**
   * Data-first: supply the state and the message together.
   *
   * **Example** (A tick with nothing to wait for)
   *
   * ```ts
   * import * as CodeStepState from "@inventory/access-web/SignIn/CodeStep.state"
   *
   * const next = CodeStepState.update(CodeStepState.initial, CodeStepState.Message.cases.Tick.make({}))
   * next.state === CodeStepState.initial // => true
   * ```
   */
  (state: State, message: Message): Stepped
} = dual(2, (state: State, message: Message): Stepped =>
  Message.match(message, {
    Send: ({ address }) =>
      State.isAnyOf(["Asking", "Entering"])(state) && state.wait === 0
        ? {
            state: State.cases.Sending.make({ address, again: State.guards.Entering(state), wait: 0 }),
            intents: [Intent.cases.SendCode.make({ address })]
          }
        : stay(state),
    Sent: () =>
      State.guards.Sending(state)
        ? stay(
            State.cases.Entering.make({ address: state.address, problem: O.none(), codeWrong: false, wait: state.wait })
          )
        : stay(state),
    SendRefused: ({ problem, wait }) =>
      State.guards.Sending(state)
        ? counting({
            state: state.again
              ? State.cases.Entering.make({ address: state.address, problem: O.some(problem), codeWrong: false, wait })
              : State.cases.Asking.make({ address: O.some(state.address), problem: O.some(problem), wait }),
            wait
          })
        : stay(state),
    Submit: ({ code, second }) =>
      State.guards.Entering(state)
        ? {
            state: State.cases.Checking.make({ address: state.address, wait: state.wait }),
            intents: [Intent.cases.CheckCode.make({ address: state.address, code, second })]
          }
        : stay(state),
    Refused: ({ problem, wait }) =>
      State.guards.Checking(state)
        ? counting({
            state: State.cases.Entering.make({
              address: state.address,
              problem: O.some(problem),
              codeWrong:
                CodeStepProblem.is.WrongEmailCode(problem) ||
                CodeStepProblem.is.ExpiredEmailCode(problem) ||
                CodeStepProblem.is.EmailAttemptsUsed(problem),
              wait: Math.max(wait, state.wait)
            }),
            wait
          })
        : stay(state),
    Accepted: () =>
      State.guards.Checking(state) ? stay(State.cases.Done.make({ address: state.address })) : stay(state),
    Tick: () => stay(tick(state)),
    Back: () =>
      State.isAnyOf(["Entering", "Done"])(state)
        ? stay(State.cases.Asking.make({ address: O.some(state.address), problem: O.none(), wait: waitOf(state) }))
        : stay(state)
  })
)
