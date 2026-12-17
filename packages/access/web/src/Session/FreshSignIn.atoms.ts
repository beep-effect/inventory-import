/**
 * Runs proofs through the auth driver and retries the waiting action once the same account is fresh.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { memberPasskeys, withFreshAccount } from "@beep/better-auth/Client"
import {
  BetterAuthRefused,
  Credentials,
  FreshSignInNeeded,
  PromptCancelled,
  SignInOutcome
} from "@beep/better-auth/ClientSchema"
import type { Email } from "@beep/schema/Email"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { UserId } from "@inventory/kernel/Ids"

import { auth } from "../Access/Auth.browser.ts"
import { retryAfterOf } from "../SignIn/CodeStep.rules.ts"
import { withAccountSelection } from "./AccountSelection.browser.ts"
import { authAnswer } from "./AuthAnswer.browser.ts"
import { FreshSignInProblem } from "./FreshSignIn.catalog.ts"
import * as FreshSignInState from "./FreshSignIn.state.ts"
import { confirmingAccount, refreshSession, sessionView } from "./Session.atoms.ts"
import { askSession } from "./Session.runtime.ts"

const { Intent, Message, State } = FreshSignInState
const problems = FreshSignInProblem.cases
const held = Atom.make(FreshSignInState.initial).pipe(Atom.keepAlive)

interface Pending {
  readonly answer: Deferred.Deferred<boolean>
  readonly email: Email
  readonly account: UserId
  readonly organization: O.Option<string>
}

const waiting = Atom.make(O.none<Pending>()).pipe(Atom.keepAlive)

const remaining = Atom.make(0).pipe(Atom.keepAlive)

/**
 * The original destination and the server's remaining wait for another sign-in code.
 * @category constants
 */
export const freshEmail = Atom.make((get) => ({
  address: O.map(get(waiting), ({ email }) => email),
  seconds: get(remaining)
}))

const countDown = Atom.fn(
  Effect.fnUntraced(function* (seconds: number, ctx: Atom.FnContext): Effect.fn.Return<void> {
    ctx.set(remaining, seconds)
    while (ctx(remaining) > 0) {
      yield* Effect.sleep("1 second")
      ctx.set(remaining, Math.max(0, ctx(remaining) - 1))
    }
  })
).pipe(Atom.keepAlive)

const activeAccount = authAnswer({
  path: "/api/auth/browser-accounts/list",
  init: { method: "GET" }
}).pipe(
  Effect.flatMap(S.decodeUnknownEffect(S.Struct({ current: UserId }))),
  Effect.map(({ current }) => current)
)

const encodeSelection = S.encodeEffect(
  S.fromJsonString(
    S.Struct({
      current: S.optionalKey(UserId),
      account: S.optionalKey(UserId)
    })
  )
)

const changeAccount = (input: {
  readonly path: "remember" | "continue"
  readonly body: { readonly current?: UserId; readonly account?: UserId }
}) =>
  encodeSelection(input.body).pipe(
    Effect.flatMap((body) =>
      authAnswer({
        path: "/api/auth/browser-accounts/" + input.path,
        init: { method: "POST", body, headers: { "content-type": "application/json" } }
      })
    ),
    Effect.mapError(() => problems.IdentityChanged.make({}))
  )

const currentSession = askSession(() => {})

const pendingChallenge = authAnswer({
  path: "/api/auth/browser-accounts/remaining",
  init: { method: "GET" }
}).pipe(Effect.flatMap(S.decodeUnknownEffect(S.Struct({ accounts: S.Array(S.Struct({ id: UserId })) }))))

const requireChallenge = (pending: Pending) =>
  pendingChallenge.pipe(
    Effect.mapError(() => problems.TryAgain.make({})),
    Effect.filterOrFail(
      ({ accounts }) => A.some(accounts, ({ id }) => id === pending.account),
      () => problems.IdentityChanged.make({})
    )
  )
const sameWorkspace = (expected: Pending) => (answer: SessionState) =>
  SessionState.actorOf(answer).pipe(
    O.map(({ organizationId }) => organizationId),
    Eq.equals(expected.organization)
  )

const sameAddress = (pending: Pending) => matchesPage(pending.email)

const requireAccount = (pending: Pending) =>
  activeAccount.pipe(
    Effect.mapError(() => problems.IdentityChanged.make({})),
    Effect.filterOrFail(
      (active) => active === pending.account,
      () => problems.IdentityChanged.make({})
    )
  )

/** Keep the old account available if the first proof causes Better Auth to clear the active cookie. */
const remember = (pending: Pending) =>
  requireAccount(pending).pipe(
    Effect.andThen(changeAccount({ path: "remember", body: { current: pending.account } })),
    Effect.mapError(() => problems.IdentityChanged.make({}))
  )

/** Confirm the account first, then restore its organization selection if the replacement session lost it. */
const confirm = (pending: Pending) =>
  requireAccount(pending).pipe(
    Effect.andThen(currentSession),
    Effect.filterOrFail(sameAddress(pending), () => problems.IdentityChanged.make({})),
    Effect.flatMap((answer) =>
      sameWorkspace(pending)(answer)
        ? Effect.void
        : O.match(pending.organization, {
            onNone: () => Effect.fail(problems.IdentityChanged.make({})),
            onSome: (organizationId) =>
              auth.setActiveOrganization(organizationId).pipe(
                Effect.andThen(requireAccount(pending)),
                Effect.andThen(currentSession),
                Effect.filterOrFail(
                  (answer) => sameAddress(pending)(answer) && sameWorkspace(pending)(answer),
                  () => problems.IdentityChanged.make({})
                ),
                Effect.asVoid
              )
          })
    ),
    Effect.mapError(() => problems.IdentityChanged.make({}))
  )

/** Continue a cleared cookie only. A choice made in another tab belongs to that tab. */
const restoreOriginal = (pending: Pending) =>
  activeAccount.pipe(
    Effect.matchEffect({
      onFailure: () =>
        changeAccount({ path: "continue", body: { account: pending.account } }).pipe(
          Effect.andThen(confirm(pending)),
          Effect.as(Message.cases.Restored.make({}))
        ),
      onSuccess: (current): Effect.Effect<FreshSignInState.Message, FreshSignInProblem> =>
        current === pending.account
          ? confirm(pending).pipe(Effect.as(Message.cases.Restored.make({})))
          : Effect.succeed(Message.cases.AccountSwitched.make({}))
    }),
    Effect.orElseSucceed(() => Message.cases.RestoreFailed.make({}))
  )

const isProblem = S.is(FreshSignInProblem)

const proofProblems: R.ReadonlyRecord<string, FreshSignInProblem> = {
  FRESH_ACCOUNT_CHANGED: problems.IdentityChanged.make({}),
  MISSING_RESPONSE: problems.MissingChallenge.make({}),
  VERIFICATION_FAILED: problems.ChallengeFailed.make({}),
  INVALID_EMAIL_OR_PASSWORD: problems.PasswordWrong.make({}),
  INVALID_OTP: problems.EmailWrong.make({}),
  OTP_EXPIRED: problems.EmailExpired.make({}),
  OTP_HAS_EXPIRED: problems.EmailExpired.make({}),
  INVALID_CODE: problems.CodeWrong.make({}),
  INVALID_BACKUP_CODE: problems.RecoveryWrong.make({}),
  INVALID_TWO_FACTOR_COOKIE: problems.ChallengeExpired.make({}),
  TOO_MANY_ATTEMPTS: problems.ChallengeAttemptsUsed.make({}),
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: problems.ChallengeAttemptsUsed.make({}),
  ACCOUNT_TEMPORARILY_LOCKED: problems.WaitToTry.make({})
}

const proofProblem = (error: unknown): FreshSignInProblem => {
  if (isProblem(error)) return error
  if (PromptCancelled.is(error)) return problems.PromptClosed.make({})
  if (!BetterAuthRefused.is(error)) return problems.TryAgain.make({})
  if (O.contains(error.status, 429)) return problems.WaitToTry.make({})
  const known = O.flatMap(error.code, (code) => R.get(proofProblems, code))
  if (O.isSome(known)) return known.value
  return problems.TryAgain.make({})
}

type Check = Exclude<FreshSignInState.Intent, { readonly _tag: "Resume" }>

const refused = (error: unknown) => Message.cases.Refused.make({ problem: proofProblem(error) })
const accepted = Message.cases.Accepted.make({})

const didSignIn = (pending: Pending) =>
  confirm(pending).pipe(
    Effect.match({ onSuccess: () => accepted, onFailure: () => Message.cases.RestoreFailed.make({}) })
  )

const check = Atom.fn(
  Effect.fnUntraced(function* (intent: Check, get: Atom.FnContext): Effect.fn.Return<void> {
    const pending = get(waiting)
    if (O.isNone(pending)) return
    const owner = pending.value
    const emailRefused = (error: unknown) => {
      const seconds = retryAfterOf(error)
      if (seconds > 0) get.set(countDown, seconds)
      return refused(error)
    }
    const afterCredential = SignInOutcome.match({
      SignedIn: () => didSignIn(owner),
      SecondFactorAsked: ({ methods }) => Effect.succeed(Message.cases.SecondFactorAsked.make({ methods }))
    })
    const message = yield* Intent.match(intent, {
      SendEmail: () =>
        requireAccount(owner).pipe(
          Effect.andThen(auth.requestCode(owner.email)),
          Effect.match({ onFailure: emailRefused, onSuccess: () => Message.cases.EmailSent.make({}) })
        ),
      CheckEmailCode: ({ code }) =>
        remember(owner).pipe(
          Effect.andThen(auth.redeemCode({ email: owner.email, code })),
          Effect.matchEffect({ onSuccess: afterCredential, onFailure: (error) => Effect.succeed(emailRefused(error)) })
        ),
      CheckPassword: ({ password }) =>
        remember(owner).pipe(
          Effect.andThen(auth.signIn(Credentials.make({ email: owner.email, password }))),
          Effect.matchEffect({
            onFailure: (error) => Effect.succeed(refused(error)),
            onSuccess: afterCredential
          })
        ),
      CheckPasskey: () =>
        remember(owner).pipe(
          Effect.andThen(memberPasskeys.signIn),
          Effect.matchEffect({
            onSuccess: afterCredential,
            onFailure: (error) => Effect.succeed(refused(error))
          })
        ),
      Verify: ({ proof, code }) =>
        requireChallenge(owner).pipe(
          Effect.andThen(auth.verifySecondFactor({ proof, code, trustBrowser: false })),
          Effect.matchEffect({
            onSuccess: () => didSignIn(owner),
            onFailure: (error) => Effect.succeed(refused(error))
          })
        ),
      Restore: () => restoreOriginal(owner),
      Resume: () => Effect.succeed(Message.cases.Closed.make({}))
    }).pipe(
      withFreshAccount(owner.account),
      withAccountSelection,
      Effect.orElseSucceed(() =>
        Intent.guards.Restore(intent) ? Message.cases.RestoreFailed.make({}) : refused(undefined)
      )
    )
    get.set(freshSignIn, message)
    // An interrupted caller still lets the current cookie write finish, then dismisses the prompt.
    if (!Message.guards.RestoreFailed(message) && Deferred.isDoneUnsafe(owner.answer))
      get.set(freshSignIn, Message.cases.Closed.make({}))
  })
).pipe(Atom.keepAlive)

/**
 * Read the prompt state or send it a message. The next state is installed before the proof starts.
 * @category constants
 */
export const freshSignIn: Atom.Writable<FreshSignInState.State, FreshSignInState.Message> = Atom.writable(
  (get) => get(held),
  (ctx, message) => {
    if (Message.guards.EmailRequested(message) && ctx.get(remaining) > 0) return
    const { state, intents } = FreshSignInState.update(ctx.get(held), message)
    ctx.set(held, state)
    ctx.set(confirmingAccount, !State.guards.Closed(state) && !State.guards.Asking(state))
    for (const intent of intents) {
      if (Intent.guards.Resume(intent)) {
        const pending = ctx.get(waiting)
        ctx.set(waiting, O.none())
        ctx.set(remaining, 0)
        ctx.set(refreshSession, undefined)
        O.map(pending, ({ answer }) => Deferred.doneUnsafe(answer, Effect.succeed(intent.again)))
      } else ctx.set(check, intent)
    }
  }
)

const matchesPage = (email: Email) => (session: SessionState) =>
  !SessionState.guards.SignedOut(session) && Eq.equals(email, session.email)

const hasPasskey = ({ account, offered }: { readonly account: UserId; readonly offered: boolean }) =>
  offered
    ? memberPasskeys.list.pipe(
        withFreshAccount(account),
        Effect.map(A.isReadonlyArrayNonEmpty),
        Effect.orElseSucceed(() => false)
      )
    : Effect.succeed(false)

/**
 * Open the prompt on a freshness refusal and retry once. A concurrent action retains its own refusal while this
 * prompt belongs to the first action. Closing it returns that action's original refusal.
 *
 * @category combinators
 */
export const withFreshSignIn = <A, E, R>(
  action: Effect.Effect<A, E, R>
): Effect.Effect<A, E, R | AtomRegistry.AtomRegistry> =>
  action.pipe(
    Effect.catchIf(
      (error): error is E & FreshSignInNeeded => FreshSignInNeeded.is(error),
      Effect.fnUntraced(function* (error): Effect.fn.Return<A, E, R | AtomRegistry.AtomRegistry> {
        const registry = yield* AtomRegistry.AtomRegistry
        if (!State.guards.Closed(registry.get(held))) return yield* error
        const page = registry.get(sessionView)
        const pageEmail = page.email
        if (O.isNone(pageEmail)) return yield* error
        const account = yield* Effect.mapError(activeAccount, () => error)
        const session = yield* Effect.mapError(currentSession, () => error)
        if (!matchesPage(pageEmail.value)(session)) return yield* error
        const organization = O.map(page.actor, ({ organizationId }) => organizationId)
        if (
          !Eq.equals(
            organization,
            O.map(SessionState.actorOf(session), ({ organizationId }) => organizationId)
          )
        )
          return yield* error
        const passkeyAvailable = yield* hasPasskey({
          account,
          offered: O.exists(page.features, ({ passkey }) => O.contains(passkey, true))
        })
        const answer = yield* Deferred.make<boolean>()
        if (!State.guards.Closed(registry.get(held))) return yield* error
        registry.set(
          waiting,
          O.some({
            answer,
            account,
            email: pageEmail.value,
            organization
          })
        )
        registry.set(
          freshSignIn,
          Message.cases.Needed.make({
            passkeyAvailable,
            emailCodeAvailable: O.exists(page.features, ({ emailCode }) => O.contains(emailCode, true))
          })
        )
        const again = yield* Deferred.await(answer).pipe(
          Effect.onInterrupt(() =>
            Effect.sync(() => {
              if (Deferred.doneUnsafe(answer, Effect.succeed(false)))
                registry.set(freshSignIn, Message.cases.Closed.make({}))
            })
          )
        )
        return again ? yield* action.pipe(withFreshAccount(account)) : yield* error
      })
    )
  )
