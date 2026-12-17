/**
 * Where a fresh sign-in stands: no prompt, the prompt open over the page, and its check. The one thing a reader must not
 * break: the action that asked for it waits and is tried again only once the person proved it is them; closing the
 * prompt fails it as it was, and the page and its other accounts are left as they were.
 *
 * **Details**
 *
 * decision: 2026-12-16-a-fresh-sign-in-is-asked-in-place
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { FreshWay } from "./values/FreshWay.value.ts"

const Secret = S.Redacted(S.String)

/**
 * Where a fresh sign-in stands
 *
 * @category models
 */
export const State = S.TaggedUnion({
  Closed: {},
  Asking: {
    way: FreshWay,
    problem: S.OptionFromNullOr(S.String).annotateKey({ description: "The last refusal's sentence; none before one" })
  },
  Checking: { way: FreshWay }
}).pipe($I.annotate("FreshSignInState", { description: "Where a fresh sign-in stands" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * No fresh sign-in is asked.
   *
   * @category models
   */
  export type Closed = Extract<State, { readonly _tag: "Closed" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace Closed {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Closed"
    }
  }
  /**
   * The prompt is open and the person proves it is them.
   *
   * @category models
   */
  export type Asking = Extract<State, { readonly _tag: "Asking" }>
  /**
   * The way chosen and the last refusal.
   *
   * @category models
   */
  export namespace Asking {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Asking"
      readonly way: FreshWay.Encoded
      readonly problem: string | null
    }
  }
  /**
   * The proof is being checked.
   *
   * @category models
   */
  export type Checking = Extract<State, { readonly _tag: "Checking" }>
  /**
   * The way being checked.
   *
   * @category models
   */
  export namespace Checking {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Checking"
      readonly way: FreshWay.Encoded
    }
  }
  /**
   * Every encoded case of a fresh sign-in.
   *
   * @category models
   */
  export type Encoded = Closed.Encoded | Asking.Encoded | Checking.Encoded
}

/**
 * What the server or the person says to the fresh sign-in
 *
 * @category models
 */
export const Message = S.TaggedUnion({
  Needed: {},
  WayChosen: { way: FreshWay },
  PasswordGiven: { password: Secret },
  PasskeyChosen: {},
  Refused: { problem: S.String },
  Accepted: {},
  Closed: {}
}).pipe($I.annotate("FreshSignInMessage", { description: "What the server or the person says to the fresh sign-in" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The server asked for a fresh sign-in before an action.
   *
   * @category models
   */
  export type Needed = Extract<Message, { readonly _tag: "Needed" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace Needed {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Needed"
    }
  }
  /**
   * The person chose a way.
   *
   * @category models
   */
  export type WayChosen = Extract<Message, { readonly _tag: "WayChosen" }>
  /**
   * The way.
   *
   * @category models
   */
  export namespace WayChosen {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WayChosen"
      readonly way: FreshWay.Encoded
    }
  }
  /**
   * The person entered their password.
   *
   * @category models
   */
  export type PasswordGiven = Extract<Message, { readonly _tag: "PasswordGiven" }>
  /**
   * The password.
   *
   * @category models
   */
  export namespace PasswordGiven {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PasswordGiven"
      readonly password: Redacted.Redacted<string>
    }
  }
  /**
   * The person asked for the passkey prompt.
   *
   * @category models
   */
  export type PasskeyChosen = Extract<Message, { readonly _tag: "PasskeyChosen" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace PasskeyChosen {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PasskeyChosen"
    }
  }
  /**
   * The proof was refused.
   *
   * @category models
   */
  export type Refused = Extract<Message, { readonly _tag: "Refused" }>
  /**
   * The refusal's sentence.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: string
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
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Accepted"
    }
  }
  /**
   * The person closed the prompt.
   *
   * @category models
   */
  export type Closed = Extract<Message, { readonly _tag: "Closed" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace Closed {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Closed"
    }
  }
  /**
   * Every encoded message to the fresh sign-in.
   *
   * @category models
   */
  export type Encoded =
    | Needed.Encoded
    | WayChosen.Encoded
    | PasswordGiven.Encoded
    | PasskeyChosen.Encoded
    | Refused.Encoded
    | Accepted.Encoded
    | Closed.Encoded
}

/**
 * Work the fresh sign-in asks for once its new state is shown
 *
 * @category models
 */
export const Intent = S.TaggedUnion({
  CheckPassword: { password: Secret },
  CheckPasskey: {},
  Resume: { again: S.Boolean }
}).pipe(
  $I.annotate("FreshSignInIntent", { description: "Work the fresh sign-in asks for once its new state is shown" })
)
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * Sign in again with the password.
   *
   * @category models
   */
  export type CheckPassword = Extract<Intent, { readonly _tag: "CheckPassword" }>
  /**
   * The password.
   *
   * @category models
   */
  export namespace CheckPassword {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckPassword"
      readonly password: Redacted.Redacted<string>
    }
  }
  /**
   * Sign in again with a passkey.
   *
   * @category models
   */
  export type CheckPasskey = Extract<Intent, { readonly _tag: "CheckPasskey" }>
  /**
   * Nothing else.
   *
   * @category models
   */
  export namespace CheckPasskey {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckPasskey"
    }
  }
  /**
   * Let the waiting action go on: tried again, or failed as it was.
   *
   * @category models
   */
  export type Resume = Extract<Intent, { readonly _tag: "Resume" }>
  /**
   * Whether it is tried again.
   *
   * @category models
   */
  export namespace Resume {
    /**
     * The encoded case.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Resume"
      readonly again: boolean
    }
  }
  /**
   * Every encoded intent of the fresh sign-in.
   *
   * @category models
   */
  export type Encoded = CheckPassword.Encoded | CheckPasskey.Encoded | Resume.Encoded
}

/**
 * No fresh sign-in is asked until the server asks for one.
 *
 * @category constants
 */
export const initial: State = State.cases.Closed.make({})

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

const stay = (state: State): Stepped => ({ state, intents: [] })

const asking = (way: FreshWay): State => State.cases.Asking.make({ way, problem: O.none() })

/**
 * The next state of the fresh sign-in and the work it asks for. A message the state has no use for leaves it as it is.
 *
 * @category combinators
 */
export const update: {
  /**
   * Data-last: supply the message in a pipe.
   *
   * **Example** (The server asks for a fresh sign-in)
   *
   * ```ts
   * import { strict as assert } from "node:assert"
   * import { pipe } from "effect/Function"
   * import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"
   *
   * const next = pipe(FreshSignInState.initial, FreshSignInState.update(FreshSignInState.Message.cases.Needed.make({})))
   * assert.equal(next.state._tag, "Asking")
   * ```
   */
  (message: Message): (state: State) => Stepped
  /**
   * Data-first: supply the state and the message together.
   *
   * **Example** (Closing the prompt fails the waiting action)
   *
   * ```ts
   * import { strict as assert } from "node:assert"
   * import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"
   *
   * const open = FreshSignInState.update(FreshSignInState.initial, FreshSignInState.Message.cases.Needed.make({})).state
   * const next = FreshSignInState.update(open, FreshSignInState.Message.cases.Closed.make({}))
   * assert.equal(next.state._tag, "Closed")
   * assert.equal(next.intents[0]?._tag, "Resume")
   * ```
   */
  (state: State, message: Message): Stepped
} = dual(2, (state: State, message: Message): Stepped =>
  Message.match(message, {
    Needed: () => (State.guards.Closed(state) ? stay(asking(FreshWay.Enum.Password)) : stay(state)),
    WayChosen: ({ way }) => (State.guards.Asking(state) ? stay(asking(way)) : stay(state)),
    PasswordGiven: ({ password }) =>
      State.guards.Asking(state)
        ? {
            state: State.cases.Checking.make({ way: FreshWay.Enum.Password }),
            intents: [Intent.cases.CheckPassword.make({ password })]
          }
        : stay(state),
    PasskeyChosen: () =>
      State.guards.Asking(state)
        ? {
            state: State.cases.Checking.make({ way: FreshWay.Enum.Passkey }),
            intents: [Intent.cases.CheckPasskey.make({})]
          }
        : stay(state),
    Refused: ({ problem }) =>
      State.guards.Checking(state)
        ? stay(State.cases.Asking.make({ way: state.way, problem: O.some(problem) }))
        : stay(state),
    Accepted: () =>
      State.guards.Checking(state)
        ? { state: initial, intents: [Intent.cases.Resume.make({ again: true })] }
        : stay(state),
    Closed: () =>
      State.guards.Closed(state)
        ? stay(state)
        : { state: initial, intents: [Intent.cases.Resume.make({ again: false })] }
  })
)
