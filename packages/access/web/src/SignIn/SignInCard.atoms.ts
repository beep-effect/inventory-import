/**
 * Run the card's transitions with {@link SignInState.update}, switch views through {@link signInView} and
 * check the second factor through {@link auth}. After verification, {@link accountChangeCompleted} refreshes
 * the session.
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

/** The card starts at {@link SignInState.initial} and keeps its state for the page's life.
 * Read and update it through {@link signInCard}. */
const held = Atom.make(SignInState.initial).pipe(Atom.keepAlive)

/**
 * Read the sign-in card's state or write a message. Each write publishes the next state from
 * {@link SignInState.update} before running each {@link SignInState.Intent} it returns.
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

/** Sends the proof and code from {@link SignInState.Intent.Verify} to {@link auth} and reports acceptance
 * or refusal to {@link signInCard}, using {@link codeProblemOf} to classify second-factor failures. */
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
