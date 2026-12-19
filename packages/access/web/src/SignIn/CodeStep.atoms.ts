/**
 * {@link codeStepOf} holds one state per {@link CodePurpose}. It runs {@link CodeStepState.update},
 * sends and checks codes through {@link auth}, and counts down to the next send.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { SignInOutcome } from "@beep/better-auth/ClientSchema"
import { perKey } from "@beep/browser/PerKey"

import { auth } from "../Access/Auth.browser.ts"
import { accountChangeCompleted, refreshSession } from "../Session/Session.atoms.ts"
import { checkFailureOf, codeProblemOf, retryAfterOf } from "./CodeStep.rules.ts"
import * as CodeStepState from "./CodeStep.state.ts"
import * as SignInState from "./SignIn.state.ts"
import { signInCard } from "./SignInCard.atoms.ts"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/** {@link perKey} keeps each purpose's step for the life of the page so a reopened view resumes where it left off. */
const heldOf = perKey((_purpose: CodePurpose) => Atom.make(CodeStepState.initial).pipe(Atom.keepAlive))

/** Send the code for a purpose. A new address's code was sent by the current address's check ({@link checkFor}),
 * so it sends nothing. */
const sendFor = ({
  purpose,
  address
}: {
  readonly purpose: CodePurpose
  readonly address: Redacted.Redacted<string>
}) =>
  CodePurpose.match(purpose, {
    SignIn: () => auth.requestCode(address),
    ResetPassword: () => auth.requestPasswordReset(address),
    VerifyAddress: () => auth.requestVerification(address),
    CurrentAddress: () => auth.requestVerification(address),
    NewAddress: () => Effect.void
  })

/** Check the code for a purpose: sign in, set the password, verify the address, or move to the new address.
 * Sign-in completes through {@link accountChangeCompleted} or moves to a second factor through {@link signInCard}. */
const checkFor = ({
  purpose,
  intent
}: {
  readonly purpose: CodePurpose
  readonly intent: CodeStepState.Intent.CheckCode
}) =>
  CodePurpose.match(purpose, {
    SignIn: () =>
      auth.redeemCode({ email: intent.address, code: intent.code }).pipe(
        Effect.flatMap((outcome) =>
          Effect.map(AtomRegistry.AtomRegistry, (registry) =>
            SignInOutcome.match(outcome, {
              SignedIn: () => registry.set(accountChangeCompleted, undefined),
              SecondFactorAsked: ({ methods }) => {
                registry.set(heldOf(CodePurpose.Enum.SignIn), CodeStepState.initial)
                registry.set(signInCard, SignInState.Message.cases.SecondFactorAsked.make({ methods }))
              }
            })
          )
        )
      ),
    ResetPassword: () =>
      O.match(intent.second, {
        onNone: () => Effect.void,
        onSome: (password) => auth.resetPassword({ email: intent.address, code: intent.code, password })
      }),
    VerifyAddress: () => auth.verifyEmail({ email: intent.address, code: intent.code }),
    CurrentAddress: () =>
      O.match(intent.second, {
        onNone: () => Effect.void,
        onSome: (email) => auth.requestEmailChange({ email, code: intent.code })
      }),
    NewAddress: () => auth.changeEmail({ email: intent.address, code: intent.code })
  })

/**
 * For one {@link CodePurpose}, read the step's {@link CodeStepState.State} or write a
 * {@link CodeStepState.Message}. Publish the state from {@link CodeStepState.update} before running the work its
 * {@link CodeStepState.Intent} requests.
 *
 * @category constructors
 */
export const codeStepOf = perKey((purpose: CodePurpose): Atom.Writable<CodeStepState.State, CodeStepState.Message> =>
  Atom.writable(
    (get) => get(heldOf(purpose)),
    (ctx, message) => {
      const { state, intents } = CodeStepState.update(ctx.get(heldOf(purpose)), message)
      ctx.set(heldOf(purpose), state)
      if (
        CodePurpose.is.NewAddress(purpose) &&
        CodeStepState.Message.guards.Back(message) &&
        CodeStepState.State.guards.Asking(state)
      )
        ctx.set(codeStepOf(CodePurpose.Enum.CurrentAddress), message)
      for (const intent of intents) {
        CodeStepState.Intent.match(intent, {
          SendCode: ({ address }) => ctx.set(sendCodeOf(purpose), address),
          CheckCode: (check) => ctx.set(checkCodeOf(purpose), check),
          CountDown: () => ctx.set(countDownOf(purpose), undefined)
        })
      }
    }
  )
)

/** Tell {@link codeStepOf} how the server answered. On success, send the success message. On refusal, send
 * the problem selected by {@link codeProblemOf} and the wait read by {@link retryAfterOf}. For a code check,
 * {@link checkFailureOf} supplies the fallback problem. */
const answer = ({
  purpose,
  done,
  refused
}: {
  readonly purpose: CodePurpose
  readonly done: CodeStepState.Message
  readonly refused: "SendRefused" | "Refused"
}) =>
  Effect.matchEffect({
    onSuccess: () => Effect.map(AtomRegistry.AtomRegistry, (registry) => registry.set(codeStepOf(purpose), done)),
    onFailure: (error: unknown) =>
      Effect.map(AtomRegistry.AtomRegistry, (registry) =>
        registry.set(
          codeStepOf(purpose),
          CodeStepState.Message.cases[refused].make({
            problem:
              refused === "SendRefused"
                ? codeProblemOf("Send")({ error, fallback: "SendFailed" })
                : codeProblemOf("Check")({ error, fallback: checkFailureOf(purpose) }),
            wait: retryAfterOf(error)
          })
        )
      )
  })

/** Sends the code; {@link codeStepOf} receives {@link CodeStepState.Message.Sent} or
 * {@link CodeStepState.Message.SendRefused}. */
const sendCodeOf = perKey((purpose: CodePurpose) =>
  Atom.fn((address: Redacted.Redacted<string>) =>
    sendFor({ purpose, address }).pipe(
      answer({ purpose, done: CodeStepState.Message.cases.Sent.make({}), refused: "SendRefused" })
    )
  ).pipe(Atom.keepAlive)
)

/** After a code is right: a verified or new address triggers {@link refreshSession}; the current address opens the
 * new one's step via {@link codeStepOf}. */
const afterAccepted = ({
  purpose,
  check
}: {
  readonly purpose: CodePurpose
  readonly check: CodeStepState.Intent.CheckCode
}) =>
  Effect.map(AtomRegistry.AtomRegistry, (registry) =>
    CodePurpose.match(purpose, {
      SignIn: () => undefined,
      ResetPassword: () => undefined,
      VerifyAddress: () => registry.set(refreshSession, undefined),
      CurrentAddress: () =>
        O.map(check.second, (address) =>
          registry.set(codeStepOf("NewAddress"), CodeStepState.Message.cases.Send.make({ address }))
        ),
      NewAddress: () => registry.set(refreshSession, undefined)
    })
  )

/** Checks the code; {@link codeStepOf} receives {@link CodeStepState.Message.Accepted} or
 * {@link CodeStepState.Message.Refused}. */
const checkCodeOf = perKey((purpose: CodePurpose) =>
  Atom.fn((check: CodeStepState.Intent.CheckCode) =>
    checkFor({ purpose, intent: check }).pipe(
      Effect.tap(() => afterAccepted({ purpose, check })),
      answer({ purpose, done: CodeStepState.Message.cases.Accepted.make({}), refused: "Refused" })
    )
  ).pipe(Atom.keepAlive)
)

/** While {@link CodeStepState.waitOf} reports time left, send {@link CodeStepState.Message.Tick}
 * to {@link codeStepOf} once a second. */
const countDownOf = perKey((purpose: CodePurpose) =>
  Atom.fn(
    Effect.fnUntraced(function* (_: void): Effect.fn.Return<void, never, AtomRegistry.AtomRegistry> {
      const registry = yield* AtomRegistry.AtomRegistry
      while (CodeStepState.waitOf(registry.get(codeStepOf(purpose))) > 0) {
        yield* Effect.sleep("1 second")
        registry.set(codeStepOf(purpose), CodeStepState.Message.cases.Tick.make({}))
      }
    })
  ).pipe(Atom.keepAlive)
)

/**
 * True while {@link codeStepOf} is in {@link CodeStepState.State.Sending} or {@link CodeStepState.State.Checking}.
 *
 * @category constructors
 */
export const codeStepWaitingOf = perKey((purpose: CodePurpose) =>
  Atom.map(codeStepOf(purpose), CodeStepState.State.isAnyOf(["Sending", "Checking"]))
)
