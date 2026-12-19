/**
 * {@link makeGrant} binds a choice to the request the person reviewed. {@link grantLocked} blocks the choice
 * while the session is changing, unconfirmed or stale.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { readerWording } from "@inventory/client/Reader.atoms"

import { changeBrowserAccount } from "../Session/BrowserAccounts.atoms.ts"
import { signedInAsked, stalePage, switching } from "../Session/Session.atoms.ts"
import { grantBook } from "./Grant.catalog.ts"
import * as GrantState from "./Grant.state.ts"

/** Approval labels from {@link grantBook} in the language supplied by {@link readerWording}.
 * @category constants
 */
export const grantLabels = Atom.map(readerWording, (words) => words.say(grantBook))

/** A pending or stale session must not authorize a request. {@link switching}, {@link signedInAsked}, {@link stalePage} and a pending {@link changeBrowserAccount} each block approval.
 * @category constants
 */
export const grantLocked = Atom.readable(
  (get) => get(switching) || get(signedInAsked) || O.isSome(get(stalePage)) || get(changeBrowserAccount).waiting
)

const { Message, update } = GrantState

/**
 * A new lookup starts a fresh review. {@link GrantState.update} advances the {@link GrantState.State}
 * for that request. The page ignores choices while {@link grantLocked} is true.
 *
 * @category constructors
 */
export const makeGrant = <Request, Failure>(input: {
  readonly review: Atom.Atom<AsyncResult.AsyncResult<O.Option<Request>, Failure>>
  readonly send: (choice: { readonly request: Request; readonly accept: boolean }) => Effect.Effect<void, Failure>
}) => {
  const held = Atom.make(O.none<{ readonly request: Request; readonly state: GrantState.State }>())
  const forRequest = (request: Request) => (entry: { readonly request: Request }) => entry.request === request
  const save = Atom.fn((choice: { readonly request: Request; readonly accept: boolean }, get) =>
    input.send(choice).pipe(
      Effect.matchCause({
        onFailure: () => Message.cases.Failed.make({}),
        onSuccess: () => Message.cases.Saved.make({})
      }),
      Effect.tap((message) =>
        Effect.sync(() => {
          const pending = get(held)
          if (O.isSome(pending) && pending.value.request === choice.request) {
            get.set(held, O.some({ request: choice.request, state: update(pending.value.state, message).state }))
          }
        })
      )
    )
  ).pipe(Atom.keepAlive)
  const state = Atom.readable((get) => {
    get(save)
    const result = get(input.review)
    if (result.waiting || !AsyncResult.isSuccess(result) || O.isNone(result.value)) return GrantState.initial
    const current = O.filter(get(held), forRequest(result.value.value))
    return O.match(current, {
      onNone: () => update(GrantState.initial, Message.cases.Reviewed.make({})).state,
      onSome: (entry) => entry.state
    })
  })
  const choose = Atom.fnSync((accept: boolean, get) => {
    const review = get(input.review)
    if (get(grantLocked) || review.waiting || !AsyncResult.isSuccess(review) || O.isNone(review.value)) return
    const step = update(get(state), Message.cases.Chosen.make({ accept }))
    get.set(held, O.some({ request: review.value.value, state: step.state }))
    for (const intent of step.intents) get.set(save, { request: review.value.value, accept: intent.accept })
  })
  return { state, choose }
}
