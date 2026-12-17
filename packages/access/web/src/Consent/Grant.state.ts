/**
 * A device or OAuth request must be reviewed before the member can answer it.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { next, settingsUpdate } from "../Session/SettingsTransition.rules.ts"
import { $I } from "../internal/identity.ts"

const accept = S.Boolean.annotateKey({ description: "Whether the member agreed to grant access" })

/** The approval page before and after a response
 *
 * @see {@link State.Encoded} for the fields carried by each case.
 * @category models
 */
export const State = S.TaggedUnion({
  Waiting: {},
  Review: {},
  Saving: { accept },
  Refused: {},
  Finished: { accept }
}).pipe($I.annotate("GrantState", { description: "The approval page before and after a response" }))
export type State = typeof State.Type
export declare namespace State {
  /** The review as held by the browser.
   * @see {@link State} for how the browser reads these cases.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Waiting" }
    | { readonly _tag: "Review" }
    | { readonly _tag: "Saving"; readonly accept: boolean }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "Finished"; readonly accept: boolean }
}

/** Events on an approval page
 *
 * @see {@link Message.Encoded} for the fields carried by each case.
 * @category models
 */
export const Message = S.TaggedUnion({
  Reviewed: {},
  Chosen: { accept },
  Saved: {},
  Failed: {}
}).pipe($I.annotate("GrantMessage", { description: "Events on an approval page" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /** The events the approval page accepts.
   * @see {@link Message} for how the browser reads these cases.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Reviewed" }
    | { readonly _tag: "Chosen"; readonly accept: boolean }
    | { readonly _tag: "Saved" }
    | { readonly _tag: "Failed" }
}

/** Submit a reviewed grant decision
 *
 * @see {@link Intent.Encoded} for the fields carried by each case.
 * @category models
 */
export const Intent = S.TaggedUnion({ Send: { accept } }).pipe(
  $I.annotate("GrantIntent", { description: "Submit a reviewed grant decision" })
)
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /** The request to make after a choice.
   * @see {@link Intent} for how the browser reads these cases.
   * @category models
   */
  export type Encoded = { readonly _tag: "Send"; readonly accept: boolean }
}

/** No application has been identified yet.
 * @category constants
 */
export const initial: State = State.cases.Waiting.make({})

/** Refuse early and duplicate presses. A failed save permits another choice.
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) =>
  Message.match(message, {
    Reviewed: () => next(State.guards.Waiting(state) ? State.cases.Review.make({}) : state),
    Chosen: ({ accept }) =>
      State.isAnyOf(["Review", "Refused"])(state)
        ? { state: State.cases.Saving.make({ accept }), intents: [Intent.cases.Send.make({ accept })] }
        : next(state),
    Saved: () => next(State.guards.Saving(state) ? State.cases.Finished.make({ accept: state.accept }) : state),
    Failed: () => next(State.guards.Saving(state) ? State.cases.Refused.make({}) : state)
  })
)
