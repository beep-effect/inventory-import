/**
 * Better Auth's browser client as Effects: sign in, make an account, sign out, make an organization, choose the
 * organization to work in. Each ends when Better Auth has answered and fails with `BetterAuthRefused`, or with
 * `BetterAuthClientNotLoaded` when the client itself could not be fetched; a screen writes no Promise. This file is the
 * one place the client's Promises come in.
 *
 * **Details**
 *
 * The one thing not to break: Better Auth's client is fetched only when one of these is first run (or `preload` is),
 * never when this module loads, so the first page of an app does not carry it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { Credentials, NewAccount, NewOrganization } from "./BetterAuthClient.schema.ts"
import {
  AccountSession,
  AuthenticatorEnrollment,
  AuthenticatorStatus,
  BetterAuthClientNotLoaded,
  BetterAuthRefused,
  ChallengeResponse,
  ClientAnswer,
  ConsentedApp,
  FreshSignInNeeded,
  OutcomeCode,
  PromptCancelled,
  SecondFactorMethod,
  SecondFactorProof,
  SignInOutcome,
  SocialProviderName
} from "./BetterAuthClient.schema.ts"
import { FreshAccount, freshAccountHeader } from "./internal/freshAccount.ts"
import { $I } from "./internal/identity.ts"
import * as SettingsReplies from "./internal/settingsReplies.ts"

class CurrentUsernameAnswer extends S.Opaque<CurrentUsernameAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({ username: S.String.pipe(S.RedactedFromValue, S.OptionFromNullOr) })
  }).pipe($I.annotate("CurrentUsernameAnswer", { description: "The current username returned by Better Auth" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class SecondFactorAnswer extends S.Opaque<SecondFactorAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({ twoFactorRedirect: S.Literal(true), twoFactorMethods: S.Array(S.Unknown) })
  }).pipe(
    $I.annotate("SecondFactorAnswer", {
      description: "Better Auth's answer to a correct password when the account has a second factor"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** Better Auth's X-Retry-After: whole seconds until it takes the request again. */
const RetrySeconds = S.FiniteFromString.check(S.isInt()).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A call of Better Auth's client, as `Effect.promise` takes one: the type is the library's, so none is named here. */
type ClientCall = Parameters<typeof Effect.promise>[0]

/** What one call of the client gives back: its answer is decoded here (`ClientAnswer`), so none is typed. */
type ClientReply = ReturnType<ClientCall>

/** What a refused answer hands the hook: the response, whose headers carry Better Auth's X-Retry-After. */
type RefusedContext = { readonly response: Response }

/**
 * Bind fresh sign-in and its follow-up requests to the original Better Auth user ID for this Effect.
 *
 * @category combinators
 */
export const withFreshAccount: {
  /**
   * Data-last: supply the account in a pipe.
   *
   * **Example** (Restoring the original organization)
   *
   * ```ts
   * import { betterAuthClient, withFreshAccount } from "@beep/better-auth/Client"
   *
   * const restore = betterAuthClient.setActiveOrganization("original-org").pipe(withFreshAccount("original-user"))
   * typeof restore.pipe // => "function"
   * ```
   */
  (
    originalUserId: string
  ): <A, E, Requirements>(self: Effect.Effect<A, E, Requirements>) => Effect.Effect<A, E, Requirements>
  /**
   * Data-first: supply the request and its account together.
   *
   * **Example** (Binding a request to the original account)
   *
   * ```ts
   * import { betterAuthClient, withFreshAccount } from "@beep/better-auth/Client"
   *
   * const restore = withFreshAccount(betterAuthClient.setActiveOrganization("original-org"), "original-user")
   * typeof restore.pipe // => "function"
   * ```
   */
  <A, E, Requirements>(
    self: Effect.Effect<A, E, Requirements>,
    originalUserId: string
  ): Effect.Effect<A, E, Requirements>
} = dual(2, <A, E, Requirements>(self: Effect.Effect<A, E, Requirements>, originalUserId: string) =>
  Effect.provideService(self, FreshAccount, O.some(originalUserId))
)

type WithHeaders = { readonly fetchOptions?: { readonly headers?: R.ReadonlyRecord<string, string> } }

type WithChallenge = {
  readonly fetchOptions?: {
    readonly headers?: R.ReadonlyRecord<string, string>
    readonly onError?: (context: RefusedContext) => void
  }
}

const challengeOptions = ChallengeResponse.pipe(
  Effect.map(
    O.match({
      onNone: (): WithChallenge => ({}),
      onSome: (token): WithChallenge => ({
        fetchOptions: { headers: R.singleton("x-captcha-response", Redacted.value(token)) }
      })
    })
  )
)

const freshAccountOptions = FreshAccount.pipe(
  Effect.map(
    O.match({
      onNone: (): WithHeaders => ({}),
      onSome: (account): WithHeaders => ({ fetchOptions: { headers: R.singleton(freshAccountHeader, account) } })
    })
  )
)

const freshCredentialOptions = Effect.gen(function* () {
  const challenge = yield* challengeOptions
  const fresh = yield* freshAccountOptions
  return O.match(O.fromUndefinedOr(fresh.fetchOptions), {
    onNone: () => challenge,
    onSome: ({ headers }) => ({ fetchOptions: { headers: { ...challenge.fetchOptions?.headers, ...headers } } })
  })
})

/**
 * The part of Better Auth's browser client (with its organization plugin) this driver calls: Better Auth's own
 * client fits it. Only a type, so this module never loads the client.
 *
 * @category models
 */
export interface BrowserClient {
  readonly $fetch: {
    (path: "/username/current", options: { readonly method: "GET" }): ClientReply
    (
      path: "/username/claim",
      options: {
        readonly method: "POST"
        readonly body: { readonly username: string; readonly previous: string | null }
      }
    ): ClientReply
  }
  readonly emailOtp: {
    readonly sendVerificationOtp: (
      body: { readonly email: string; readonly type: "sign-in" | "email-verification" } & WithChallenge
    ) => ClientReply
    readonly verifyEmail: (body: { readonly email: string; readonly otp: string } & WithChallenge) => ClientReply
    readonly requestPasswordReset: (body: { readonly email: string } & WithChallenge) => ClientReply
    readonly resetPassword: (
      body: { readonly email: string; readonly otp: string; readonly password: string } & WithChallenge
    ) => ClientReply
    readonly requestEmailChange: (
      body: { readonly newEmail: string; readonly otp: string } & WithChallenge
    ) => ClientReply
    readonly changeEmail: (body: { readonly newEmail: string; readonly otp: string } & WithChallenge) => ClientReply
  }
  readonly signIn: {
    readonly username: (body: { readonly username: string; readonly password: string } & WithChallenge) => ClientReply
    readonly emailOtp: (body: { readonly email: string; readonly otp: string } & WithChallenge) => ClientReply
    readonly email: (body: { readonly email: string; readonly password: string } & WithChallenge) => ClientReply
  }
  readonly twoFactor: {
    readonly verifyTotp: (body: { readonly code: string; readonly trustDevice: boolean } & WithHeaders) => ClientReply
    readonly verifyBackupCode: (
      body: { readonly code: string; readonly trustDevice: boolean } & WithHeaders
    ) => ClientReply
  }
  readonly signUp: {
    readonly email: (
      body: { readonly name: string; readonly email: string; readonly password: string } & WithChallenge
    ) => ClientReply
  }
  readonly signOut: () => ClientReply
  readonly organization: {
    readonly create: (body: { readonly name: string; readonly slug: string }) => ClientReply
    readonly setActive: (body: {
      readonly organizationId: string
      readonly fetchOptions: { readonly signal: AbortSignal; readonly headers?: R.ReadonlyRecord<string, string> }
    }) => ClientReply
  }
}

/**
 * One call of the client: its Promise taken in here, its answer decoded, an error in it a `BetterAuthRefused`. What
 * Better Auth answered is handed on for the steps that read more than whether it did what was asked.
 */
const answered = Effect.fnUntraced(function* (call: ClientCall): Effect.fn.Return<unknown, BetterAuthRefused> {
  const answer = yield* Effect.tryPromise({ try: call, catch: BetterAuthRefused.unanswered })
  const { error } = yield* ClientAnswer.decodeUnknownEffect(answer).pipe(Effect.mapError(BetterAuthRefused.unanswered))
  if (O.isSome(error)) return yield* error.value
  return answer
})

/** One call of the client whose answer says only whether Better Auth did what was asked. */
const asked = (call: ClientCall): Effect.Effect<void, BetterAuthRefused> => Effect.asVoid(answered(call))

/**
 * A call that may be refused for too many attempts: the refusal carries Better Auth's X-Retry-After, read from the
 * refused response by the hook the call is handed, so a screen counts down to the next try.
 */
const timed = (
  call: (onError: (context: RefusedContext) => void) => ClientReply
): Effect.Effect<void, BetterAuthRefused> =>
  Effect.suspend(() => {
    const seen = MutableRef.make(O.none<number>())
    const onError = (context: RefusedContext) =>
      seen.pipe(
        MutableRef.set(
          O.flatMap(O.fromNullishOr(context.response.headers.get("X-Retry-After")), RetrySeconds.decodeUnknownOption)
        )
      )
    return asked(() => call(onError)).pipe(
      Effect.mapError((refused) =>
        BetterAuthRefused.make({
          status: refused.status,
          code: refused.code,
          sentence: refused.sentence,
          retryAfter: seen.pipe(
            MutableRef.get,
            O.orElse(() => refused.retryAfter)
          )
        })
      )
    )
  })

/** The challenge's headers, with the hook that reads a refused response's X-Retry-After. */
const timedOptions = ({
  options,
  onError
}: {
  readonly options: WithChallenge
  readonly onError: (context: RefusedContext) => void
}): WithChallenge => ({
  fetchOptions: { ...options.fetchOptions, onError }
})

/**
 * A refusal whose code is no refusal, said as the case it is: a fresh sign-in needed, or a prompt the person closed.
 * Every other refusal is handed on as it came.
 */
const outcomeOf = (
  refused: BetterAuthRefused
): Effect.Effect<never, BetterAuthRefused | FreshSignInNeeded | PromptCancelled> =>
  refused.code.pipe(
    O.flatMap(OutcomeCode.decodeUnknownOption),
    O.match({
      onNone: () => Effect.fail(refused),
      onSome: (code) =>
        OutcomeCode.match(code, {
          SESSION_NOT_FRESH: () => Effect.fail(FreshSignInNeeded.make({})),
          AUTH_CANCELLED: () => Effect.fail(PromptCancelled.make({}))
        })
    })
  )

/**
 * A correct password's answer: a second factor asked, with the methods the page can show, or signed in.
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
 */
const signInOutcomeOf = (answer: unknown): SignInOutcome =>
  O.match(SecondFactorAnswer.decodeUnknownOption(answer), {
    onNone: () => SignInOutcome.cases.SignedIn.make({}),
    onSome: ({ data }) =>
      SignInOutcome.cases.SecondFactorAsked.make({
        methods: A.getSomes(A.map(data.twoFactorMethods, (method) => SecondFactorMethod.decodeUnknownOption(method)))
      })
  })

/** A one-time code sent to an address, to sign in with or to verify the address, through the client `load` fetches. */
const sentCode = <NotLoaded>(input: {
  readonly load: Effect.Effect<BrowserClient, NotLoaded>
  readonly email: Redacted.Redacted<string>
  readonly options: typeof freshCredentialOptions
  readonly type: Parameters<BrowserClient["emailOtp"]["sendVerificationOtp"]>[0]["type"]
}): Effect.Effect<void, BetterAuthRefused | NotLoaded> =>
  Effect.all([input.load, input.options], {
    concurrency: 1
  }).pipe(
    Effect.flatMap(([client, options]) =>
      timed((onError) =>
        client.emailOtp.sendVerificationOtp({
          email: Redacted.value(input.email),
          type: input.type,
          ...timedOptions({ options, onError })
        })
      )
    )
  )

/**
 * What a screen can ask of Better Auth. A refusal carries the SDK's code when it gives one. The app asks its own
 * session endpoint to learn who is signed in afterwards. `NotLoaded` is how fetching the client fails: the page's
 * client fails with `BetterAuthClientNotLoaded`, a test's client already in hand with nothing.
 *
 * @category models
 */
export interface BetterAuthClient<NotLoaded = BetterAuthClientNotLoaded> {
  /**
   * Fetches Better Auth's client now, so the first press does not wait for it. Never fails: a client that does not
   * load is logged at Debug, and the press that needs it says so.
   */
  readonly preload: Effect.Effect<void>
  /**
   * Signs in with an email and a password: Better Auth sets the session cookie, or, for an account with a second
   * factor, answers which methods it asks for before it does.
   */
  readonly signIn: (credentials: Credentials) => Effect.Effect<SignInOutcome, BetterAuthRefused | NotLoaded>
  /** Signs in with a member's claimed username and existing password, as `signIn` does. */
  readonly signInUsername: (credentials: {
    readonly username: Redacted.Redacted<string>
    readonly password: Redacted.Redacted<string>
  }) => Effect.Effect<SignInOutcome, BetterAuthRefused | NotLoaded>
  /**
   * Finishes a sign-in whose password was right with the second factor: the authenticator's code or a recovery code.
   * `trustBrowser` asks Better Auth not to ask this browser again for thirty days; a recovery code never asks it.
   */
  readonly verifySecondFactor: (input: {
    readonly proof: SecondFactorProof
    readonly code: Redacted.Redacted<string>
    readonly trustBrowser: boolean
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Reads the username on the current authenticated account. */
  readonly currentUsername: Effect.Effect<O.Option<Redacted.Redacted<string>>, BetterAuthRefused | NotLoaded>
  /** Claims a username for the current authenticated account. */
  readonly claimUsername: (input: {
    readonly username: Redacted.Redacted<string>
    readonly previous: O.Option<Redacted.Redacted<string>>
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Asks for a sign-in code at the verified address. */
  readonly requestCode: (email: Redacted.Redacted<string>) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Exchanges the code for a session or a pending second factor. */
  readonly redeemCode: (input: {
    readonly email: Redacted.Redacted<string>
    readonly code: Redacted.Redacted<string>
  }) => Effect.Effect<SignInOutcome, BetterAuthRefused | NotLoaded>
  /** Asks for a code that marks the address verified. */
  readonly requestVerification: (email: Redacted.Redacted<string>) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Marks the address verified when the code matches. */
  readonly verifyEmail: (input: {
    readonly email: Redacted.Redacted<string>
    readonly code: Redacted.Redacted<string>
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Asks for a code that can set a new password. */
  readonly requestPasswordReset: (
    email: Redacted.Redacted<string>
  ) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Sets a new password when the code matches. */
  readonly resetPassword: (input: {
    readonly email: Redacted.Redacted<string>
    readonly code: Redacted.Redacted<string>
    readonly password: Redacted.Redacted<string>
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Asks for a code at the new address after the current address's code matches. */
  readonly requestEmailChange: (input: {
    readonly email: Redacted.Redacted<string>
    readonly code: Redacted.Redacted<string>
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Changes the signed-in account's address when the code matches. */
  readonly changeEmail: (input: {
    readonly email: Redacted.Redacted<string>
    readonly code: Redacted.Redacted<string>
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Makes an account and signs it in. */
  readonly signUp: (account: NewAccount) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Ends the session of this browser. */
  readonly signOut: Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Makes an organization the signed-in person is the admin of. */
  readonly createOrganization: (organization: NewOrganization) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /**
   * Moves the session to another organization the person belongs to; the server checks the membership. Interrupted, its
   * request is aborted, so an abandoned switch does not complete.
   * decision: 2026-12-01-switching-organization-locks-until-the-session-answers
   */
  readonly setActiveOrganization: (organizationId: string) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
}

/**
 * The client's calls as Effects, on a Better Auth client that `load` fetches when first needed.
 *
 * **Example** (Returning a client-load refusal to the caller)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeBetterAuthClient } from "@beep/better-auth/Client"
 *
 * const client = makeBetterAuthClient(Effect.fail("Client unavailable"))
 * const signOutFailure = Effect.flip(client.signOut)
 * const refusal = await Effect.runPromise(signOutFailure)
 * refusal // => "Client unavailable"
 * ```
 *
 * @category constructors
 */
export const makeBetterAuthClient = <NotLoaded>(
  load: Effect.Effect<BrowserClient, NotLoaded>
): BetterAuthClient<NotLoaded> => ({
  preload: Effect.asVoid(load).pipe(
    Effect.ignore({ log: "Debug", message: "Better Auth's client was not fetched ahead" })
  ),
  signIn: Effect.fn("BetterAuthClient.signIn")(function* ({
    email,
    password
  }): Effect.fn.Return<SignInOutcome, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* freshCredentialOptions
    const answer = yield* answered(() =>
      client.signIn.email({
        email: Redacted.value(email),
        password: Redacted.value(password),
        ...options
      })
    )
    return signInOutcomeOf(answer)
  }),
  signInUsername: Effect.fn("BetterAuthClient.signInUsername")(function* ({
    username,
    password
  }): Effect.fn.Return<SignInOutcome, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* freshCredentialOptions
    const answer = yield* answered(() =>
      client.signIn.username({ username: Redacted.value(username), password: Redacted.value(password), ...options })
    )
    return signInOutcomeOf(answer)
  }),
  verifySecondFactor: Effect.fn("BetterAuthClient.verifySecondFactor")(function* ({
    proof,
    code,
    trustBrowser
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* freshAccountOptions
    const body = { code: Redacted.value(code), trustDevice: trustBrowser, ...options }
    return yield* asked(() =>
      SecondFactorProof.match(proof, {
        Authenticator: () => client.twoFactor.verifyTotp(body),
        RecoveryCode: () => client.twoFactor.verifyBackupCode({ ...body, trustDevice: false })
      })
    )
  }),
  currentUsername: Effect.gen(function* () {
    const client = yield* load
    const reply = yield* Effect.tryPromise({
      try: () => client.$fetch("/username/current", { method: "GET" }),
      catch: BetterAuthRefused.unanswered
    })
    const { data } = yield* CurrentUsernameAnswer.decodeUnknownEffect(reply).pipe(
      Effect.mapError(BetterAuthRefused.unanswered)
    )
    return data.username
  }),
  claimUsername: Effect.fn("BetterAuthClient.claimUsername")(function* ({
    username,
    previous
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    yield* asked(() =>
      client.$fetch("/username/claim", {
        method: "POST",
        body: {
          username: Redacted.value(username),
          previous: O.match(previous, { onNone: () => null, onSome: Redacted.value })
        }
      })
    )
  }),
  requestCode: Effect.fn("BetterAuthClient.requestCode")((email) =>
    sentCode({ load, email, type: "sign-in", options: freshCredentialOptions })
  ),
  redeemCode: Effect.fn("BetterAuthClient.redeemCode")(function* ({
    email,
    code
  }): Effect.fn.Return<SignInOutcome, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* freshCredentialOptions
    const answer = yield* answered(() =>
      client.signIn.emailOtp({ email: Redacted.value(email), otp: Redacted.value(code), ...options })
    )
    return signInOutcomeOf(answer)
  }),
  requestVerification: Effect.fn("BetterAuthClient.requestVerification")((email) =>
    sentCode({ load, email, type: "email-verification", options: challengeOptions })
  ),
  verifyEmail: Effect.fn("BetterAuthClient.verifyEmail")(function* ({
    email,
    code
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.emailOtp.verifyEmail({ email: Redacted.value(email), otp: Redacted.value(code), ...options })
    )
  }),
  requestPasswordReset: Effect.fn("BetterAuthClient.requestPasswordReset")(function* (email): Effect.fn.Return<
    void,
    BetterAuthRefused | NotLoaded
  > {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* timed((onError) =>
      client.emailOtp.requestPasswordReset({ email: Redacted.value(email), ...timedOptions({ options, onError }) })
    )
  }),
  resetPassword: Effect.fn("BetterAuthClient.resetPassword")(function* ({
    email,
    code,
    password
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.emailOtp.resetPassword({
        email: Redacted.value(email),
        otp: Redacted.value(code),
        password: Redacted.value(password),
        ...options
      })
    )
  }),
  requestEmailChange: Effect.fn("BetterAuthClient.requestEmailChange")(function* ({
    email,
    code
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.emailOtp.requestEmailChange({
        newEmail: Redacted.value(email),
        otp: Redacted.value(code),
        ...options
      })
    )
  }),
  changeEmail: Effect.fn("BetterAuthClient.changeEmail")(function* ({
    email,
    code
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.emailOtp.changeEmail({ newEmail: Redacted.value(email), otp: Redacted.value(code), ...options })
    )
  }),
  signUp: Effect.fn("BetterAuthClient.signUp")(function* ({
    name,
    email,
    password
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.signUp.email({
        name,
        email: Redacted.value(email),
        password: Redacted.value(password),
        ...options
      })
    )
  }),
  signOut: Effect.flatMap(load, (client) => asked(() => client.signOut())).pipe(
    Effect.withSpan("BetterAuthClient.signOut")
  ),
  createOrganization: Effect.fn("BetterAuthClient.createOrganization")(function* ({
    name,
    slug
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    return yield* asked(() => client.organization.create({ name, slug }))
  }),
  setActiveOrganization: Effect.fn("BetterAuthClient.setActiveOrganization")(
    function* (organizationId): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
      const client = yield* load
      const options = yield* freshAccountOptions
      return yield* asked((signal) =>
        client.organization.setActive({ organizationId, fetchOptions: { ...options.fetchOptions, signal } })
      )
    }
  )
})

const browserModule = Effect.tryPromise({
  try: () => import("./internal/browserClient.ts"),
  catch: BetterAuthClientNotLoaded.fromCause
})

class PasskeyListAnswer extends S.Opaque<PasskeyListAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Array(S.Struct({ id: S.NonEmptyString, name: S.OptionFromOptionalNullOr(S.NonEmptyString) }))
  }).pipe(
    $I.annotate("PasskeyListAnswer", { description: "The passkeys Better Auth returns for the signed-in member" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * Start social sign-in in the browser. The server decides whether that provider is configured.
 *
 * @category programs
 */
export const signInSocial = (provider: SocialProviderName) =>
  browserModule.pipe(
    Effect.flatMap(({ socialSignIn }) =>
      asked(() => socialSignIn.start({ provider, callbackURL: "/", errorCallbackURL: "/sign-in" })).pipe(
        Effect.withSpan("BetterAuthClient.signInSocial")
      )
    )
  )

/**
 * Start single sign-on for a work email in the browser. The server refuses an email whose domain has no verified
 * provider; otherwise the page goes to the organization's sign-in.
 *
 * @category programs
 */
export const signInSso = (email: Redacted.Redacted<string>) =>
  browserModule.pipe(
    Effect.flatMap(({ ssoSignIn }) =>
      asked(() =>
        ssoSignIn.start("/sign-in/sso", {
          method: "POST",
          body: { email: Redacted.value(email), callbackURL: "/", errorCallbackURL: "/" }
        })
      ).pipe(Effect.withSpan("BetterAuthClient.signInSso"))
    )
  )

/**
 * Ask Google One Tap to prompt. Dismissal and a missing script leave the caller to keep the form.
 *
 * @category programs
 */
export const promptOneTap = (clientId: string) =>
  browserModule.pipe(
    Effect.flatMap(({ googleOneTapClient }) =>
      Effect.tryPromise({
        try: () =>
          googleOneTapClient(clientId).oneTap({
            callbackURL: "/",
            cancelOnTapOutside: true,
            onPromptNotification: () => undefined
          }),
        catch: BetterAuthRefused.unanswered
      })
    ),
    Effect.ignore({ log: "Debug", message: "Google One Tap did not prompt; the sign-in form stays" })
  )

/**
 * The part of Better Auth's passkey client this driver calls: Better Auth's own fits it. Only a type, so this module
 * never loads the client.
 *
 * @category models
 */
export interface PasskeyCalls {
  readonly add: (body: { readonly name: string } & WithHeaders) => ClientReply
  readonly signIn: (options?: WithHeaders) => ClientReply
  readonly remove: (body: { readonly id: string }) => ClientReply
  readonly list: (options?: WithHeaders) => ClientReply
}

/**
 * Add, list and remove the current member's passkeys, or sign in with one, on the passkey client `load` fetches. Adding
 * one may ask for a fresh sign-in (`FreshSignInNeeded`), and a prompt the person closes is `PromptCancelled`, not a
 * refusal.
 *
 * **Example** (Saying a closed passkey prompt as no refusal)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeMemberPasskeys } from "@beep/better-auth/Client"
 * import { PromptCancelled } from "@beep/better-auth/ClientSchema"
 *
 * const closed = Promise.resolve({ data: null, error: { status: 400, code: "AUTH_CANCELLED" } })
 * const passkeys = makeMemberPasskeys(
 *   Effect.succeed({
 *     add: () => closed,
 *     signIn: () => closed,
 *     remove: () => closed,
 *     list: () => Promise.resolve({ data: [] })
 *   })
 * )
 * const failure = await Effect.runPromise(passkeys.signIn.pipe(Effect.flip))
 * PromptCancelled.is(failure) // => true
 * ```
 *
 * @category constructors
 */
export const makeMemberPasskeys = <NotLoaded>(load: Effect.Effect<PasskeyCalls, NotLoaded>) => {
  /** A passkey step with its outcomes said as their cases. */
  const withOutcomes = <A>(step: Effect.Effect<A, BetterAuthRefused | NotLoaded>) =>
    Effect.catchIf(step, BetterAuthRefused.is, outcomeOf)
  const withFreshOptions = Effect.gen(function* () {
    const passkeys = yield* load
    const options = yield* freshAccountOptions
    return { passkeys, options }
  })
  return {
    add: (name: string) =>
      withFreshOptions.pipe(
        Effect.flatMap(({ passkeys, options }) => asked(() => passkeys.add({ name, ...options }))),
        withOutcomes
      ),
    signIn: withFreshOptions.pipe(
      Effect.flatMap(({ passkeys, options }) => answered(() => passkeys.signIn(options))),
      Effect.map(signInOutcomeOf),
      withOutcomes
    ),
    remove: (id: string) => load.pipe(Effect.flatMap((passkeys) => asked(() => passkeys.remove({ id })))),
    list: withFreshOptions.pipe(
      Effect.flatMap(({ passkeys, options }) =>
        Effect.tryPromise({ try: () => passkeys.list(options), catch: BetterAuthRefused.unanswered })
      ),
      Effect.flatMap((answer) =>
        PasskeyListAnswer.decodeUnknownEffect(answer).pipe(Effect.mapError(BetterAuthRefused.unanswered))
      ),
      Effect.map(({ data }) => data)
    )
  }
}

/**
 * The current member's passkeys on this origin, on Better Auth's passkey client fetched when first needed.
 *
 * @category constants
 */
export const memberPasskeys = makeMemberPasskeys(browserModule.pipe(Effect.map((module) => module.passkeys)))

/**
 * Better Auth for the page: at /api/auth on its own origin, its client fetched the first time it is needed. The
 * module system keeps the one copy, so asking again costs nothing.
 * decision: 2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload
 *
 * @category constants
 */
export const betterAuthClient: BetterAuthClient = makeBetterAuthClient(
  browserModule.pipe(Effect.map((module) => module.browserClient))
)

/**
 * Native Better Auth requests used by the account settings driver.
 *
 * @category models
 */
export interface SettingsCalls {
  readonly currentSession: (options: WithHeaders) => ClientReply
  readonly listSessions: (options: WithHeaders) => ClientReply
  readonly revokeSession: (body: { readonly token: string } & WithHeaders) => ClientReply
  readonly changePassword: (
    body: {
      readonly currentPassword: string
      readonly newPassword: string
    } & WithHeaders
  ) => ClientReply
  readonly connectDiscord: (options: WithHeaders) => ClientReply
  readonly listLinkedLogins: (options: WithHeaders) => ClientReply
  readonly listConsentedApps: (options: WithHeaders) => ClientReply
  readonly appName: (options: { readonly clientId: string } & WithHeaders) => ClientReply
  readonly revokeConsent: (body: { readonly id: string } & WithHeaders) => ClientReply
  readonly authenticatorStatus: (options: WithHeaders) => ClientReply
  readonly requestEnrollmentCode: (body: { readonly email: string } & WithHeaders) => ClientReply
  readonly redeemEnrollmentCode: (body: { readonly email: string; readonly otp: string } & WithHeaders) => ClientReply
  readonly enrollAuthenticator: (body: { readonly password?: string } & WithHeaders) => ClientReply
  readonly verifyAuthenticator: (body: { readonly code: string } & WithHeaders) => ClientReply
  readonly regenerateBackupCodes: (body: { readonly password?: string } & WithHeaders) => ClientReply
}

const readSettingsReply =
  <A>(schema: S.Decoder<A>) =>
  (call: ClientCall): Effect.Effect<A, BetterAuthRefused> =>
    answered(call).pipe(
      Effect.flatMap((answer) =>
        P.hasProperty(answer, "data")
          ? S.decodeUnknownEffect(schema)(answer.data).pipe(Effect.mapError(BetterAuthRefused.unanswered))
          : Effect.fail(BetterAuthRefused.unanswered())
      )
    )

const socialProvider = S.decodeUnknownOption(SocialProviderName)

const authenticatorProofHeaders = (options: WithHeaders): WithHeaders => ({
  fetchOptions: {
    headers: { ...options.fetchOptions?.headers, "x-inventory-authenticator": "enroll" }
  }
})

/**
 * Read and update the member's sessions, credentials, authorizations and authenticator. Call with
 * `withFreshAccount` for the account the page is showing. A fresh-session refusal becomes `FreshSignInNeeded`.
 *
 * @category constructors
 */
export const makeAccountSettings = <NotLoaded>(load: Effect.Effect<SettingsCalls, NotLoaded>) => {
  const withHeaders = (headers: typeof freshAccountOptions) =>
    Effect.fnUntraced(function* <A>(
      request: (client: SettingsCalls, options: WithHeaders) => Effect.Effect<A, BetterAuthRefused>
    ): Effect.fn.Return<A, BetterAuthRefused | FreshSignInNeeded | NotLoaded> {
      const client = yield* load
      const options = yield* headers
      return yield* request(client, options).pipe(
        Effect.catchIf(
          (refused) => O.contains(refused.code, "SESSION_NOT_FRESH"),
          () => Effect.fail(FreshSignInNeeded.make({}))
        )
      )
    })

  const run = <A>(request: (client: SettingsCalls, options: WithHeaders) => Effect.Effect<A, BetterAuthRefused>) =>
    withHeaders(freshAccountOptions)(request)

  return {
    listSessions: run(
      Effect.fnUntraced(function* (
        client: SettingsCalls,
        options: WithHeaders
      ): Effect.fn.Return<ReadonlyArray<AccountSession>, BetterAuthRefused> {
        const current = yield* readSettingsReply(SettingsReplies.CurrentSession)(() => client.currentSession(options))
        const rows = yield* readSettingsReply(SettingsReplies.listedSessions)(() => client.listSessions(options))
        return A.map(rows, ({ userAgent, ...row }) =>
          AccountSession.make({ ...row, device: userAgent, current: row.id === current.session.id })
        )
      })
    ),
    revokeSession: (token: Redacted.Redacted<string>) =>
      run((client, options) =>
        readSettingsReply(SettingsReplies.SessionRevoked)(() =>
          client.revokeSession({ token: Redacted.value(token), ...options })
        ).pipe(Effect.asVoid)
      ),
    changePassword: ({
      currentPassword,
      newPassword
    }: {
      readonly currentPassword: Redacted.Redacted<string>
      readonly newPassword: Redacted.Redacted<string>
    }) =>
      run((client, options) =>
        asked(() =>
          client.changePassword({
            currentPassword: Redacted.value(currentPassword),
            newPassword: Redacted.value(newPassword),
            ...options
          })
        )
      ),
    connectDiscord: run((client, options) => asked(() => client.connectDiscord(options))),
    listLinkedLogins: run((client, options) =>
      readSettingsReply(SettingsReplies.linkedLogins)(() => client.listLinkedLogins(options)).pipe(
        Effect.map((logins) => A.dedupe(A.getSomes(A.map(logins, ({ providerId }) => socialProvider(providerId)))))
      )
    ),
    listConsentedApps: run((client, options) =>
      readSettingsReply(SettingsReplies.consents)(() => client.listConsentedApps(options)).pipe(
        Effect.flatMap((consents) =>
          Effect.forEach(
            consents,
            (consent) =>
              readSettingsReply(SettingsReplies.OAuthClientName)(() =>
                client.appName({ clientId: consent.clientId, ...options })
              ).pipe(
                Effect.map(({ client_name }) => client_name),
                Effect.catchIf(
                  (refused) => O.contains(refused.status, 404),
                  () => Effect.succeedNone
                ),
                Effect.map((name) => ConsentedApp.make({ ...consent, name }))
              ),
            { concurrency: 4 }
          )
        )
      )
    ),
    revokeConsent: (id: string) => run((client, options) => asked(() => client.revokeConsent({ id, ...options }))),
    authenticatorStatus: run((client, options) =>
      readSettingsReply(AuthenticatorStatus)(() => client.authenticatorStatus(options))
    ),
    requestAuthenticatorEnrollmentCode: (email: Redacted.Redacted<string>) =>
      withHeaders(freshCredentialOptions)((client, options) =>
        asked(() =>
          client.requestEnrollmentCode({ email: Redacted.value(email), ...authenticatorProofHeaders(options) })
        )
      ),
    redeemAuthenticatorEnrollmentCode: ({
      email,
      code
    }: {
      readonly email: Redacted.Redacted<string>
      readonly code: Redacted.Redacted<string>
    }) =>
      withHeaders(freshCredentialOptions)((client, options) =>
        asked(() =>
          client.redeemEnrollmentCode({
            email: Redacted.value(email),
            otp: Redacted.value(code),
            ...authenticatorProofHeaders(options)
          })
        )
      ),
    enrollAuthenticator: (password: O.Option<Redacted.Redacted<string>>) =>
      run((client, options) =>
        readSettingsReply(AuthenticatorEnrollment)(() =>
          client.enrollAuthenticator({ ...R.getSomes({ password: O.map(password, Redacted.value) }), ...options })
        )
      ),
    verifyAuthenticator: (code: Redacted.Redacted<string>) =>
      run((client, options) =>
        asked(() => client.verifyAuthenticator({ code: Redacted.value(code), ...authenticatorProofHeaders(options) }))
      ),
    regenerateBackupCodes: (password: O.Option<Redacted.Redacted<string>>) =>
      run((client, options) =>
        readSettingsReply(SettingsReplies.NewBackupCodes)(() =>
          client.regenerateBackupCodes({ ...R.getSomes({ password: O.map(password, Redacted.value) }), ...options })
        ).pipe(Effect.map(({ backupCodes }) => backupCodes))
      )
  }
}

/**
 * The signed-in member's account settings, using Better Auth's lazy browser client.
 *
 * @category constants
 */
export const accountSettings = makeAccountSettings(browserModule.pipe(Effect.map((module) => module.settingsCalls)))

// Browser operations share this public entry so the web never imports the server adapter.
export {
  /** Return the signed authorization request and the person's choice to the issuer.
   * @category programs
   */
  answerConsent,
  /** Look up the name of the application asking for access.
   * @category programs
   */
  publicClientName
} from "./Consent.service.ts"
export {
  /** Approve or deny the exact code just reviewed.
   * @category programs
   */
  answerDevice,
  /** A device may use an unregistered client. Keep its ID visible when no name is available.
   * @category programs
   */
  reviewDevice
} from "./Device.service.ts"
export {
  /** Only Better Auth's signed cookie chooses the original session. Discard the returned account and token.
   *
   * @category programs
   */
  stopImpersonating
} from "./Operator.service.ts"
export type {
  /** The public fields for one organization's sign-in connection.
   * @category models
   */
  OrganizationConnection,
  /** Explicit OpenID Connect endpoints avoid granting an external issuer trust as an app origin.
   * @category models
   */
  OrganizationRegistration
} from "./Organization.service.ts"
export {
  /** Bind the organization operations to a browser transport.
   * @category constructors
   */
  makeOrganizationClient,
  /** Requests from the organization page, using Better Auth's native fetch with its page headers.
   * @category constants
   */
  organizationClient
} from "./Organization.service.ts"
export {
  /** Bind the demo contract to the two public POST routes. A demo receipt requires exactly HTTP 200.
   *
   * @category constructors
   */
  makeDemoBrowser,
  /** Bind account and recovery routes to the application's identifier and email codecs and untraced transport.
   *
   * @category constructors
   */
  makeSessionBrowser
} from "./SessionBrowser.service.ts"
