/**
 * Runs the sign-in card's machine: its state, the view it shows, the check of a second factor through the driver, and
 * the session read again once that check passed.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { auth } from "../Access/Auth.browser.ts"
import { accountChangeCompleted } from "../Session/Session.atoms.ts"
import { codeProblemOf } from "./CodeStep.rules.ts"
import * as SignInState from "./SignIn.state.ts"
import { signInView } from "./SignInView.atoms.ts"
import { SignInView } from "./values/SignInView.value.ts"

/** The card's state, kept for the page's life. */
const held = Atom.make(SignInState.initial).pipe(Atom.keepAlive)

/**
 * The sign-in card: read its state, write a message to it. Writing publishes the next state, then starts the work it
 * asks for.
 *
 * @category constants
 */
export const signInCard: Atom.Writable<SignInState.State, SignInState.Message> = Atom.writable(
  (get) => get(held),
  (ctx, message) => {
    const { state, intents } = SignInState.update(ctx.get(held), message)
    ctx.set(held, state)
    for (const intent of intents) {
      SignInState.Intent.match(intent, {
        ShowSecondFactor: () => ctx.set(signInView, SignInView.Enum.SecondFactor),
        ShowPassword: () => ctx.set(signInView, SignInView.Enum.Password),
        Verify: (verify) => ctx.set(verifySecondFactor, verify),
        RefreshSession: () => ctx.set(accountChangeCompleted, undefined)
      })
    }
  }
)

/** Checks the second factor; the card hears Accepted or Refused, in the sign-in step's words. */
const verifySecondFactor = Atom.fn((verify: SignInState.Intent.Verify) =>
  auth.verifySecondFactor({ proof: verify.proof, code: verify.code, trustBrowser: verify.trust }).pipe(
    Effect.matchEffect({
      onSuccess: () =>
        Effect.map(AtomRegistry.AtomRegistry, (registry) =>
          registry.set(signInCard, SignInState.Message.cases.Accepted.make({}))
        ),
      onFailure: (error) =>
        Effect.map(AtomRegistry.AtomRegistry, (registry) =>
          registry.set(
            signInCard,
            SignInState.Message.cases.Refused.make({
              problem: codeProblemOf("SecondFactor")({ error, fallback: "SignInFailed" })
            })
          )
        )
    })
  )
).pipe(Atom.keepAlive)
