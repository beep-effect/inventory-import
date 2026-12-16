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

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { Credentials, NewAccount, NewOrganization, SocialProviderName } from "./BetterAuthClient.schema.ts"
import {
  BetterAuthClientNotLoaded,
  BetterAuthRefused,
  ChallengeResponse,
  ClientAnswer
} from "./BetterAuthClient.schema.ts"
import { $I } from "./internal/identity.ts"

class CurrentUsernameAnswer extends S.Opaque<CurrentUsernameAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({ username: S.String.pipe(S.RedactedFromValue, S.OptionFromNullOr) })
  }).pipe($I.annotate("CurrentUsernameAnswer", { description: "The current username returned by Better Auth" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/** A call of Better Auth's client, as `Effect.promise` takes one: the type is the library's, so none is named here. */
type ClientCall = Parameters<typeof Effect.promise>[0]

/** What one call of the client gives back: its answer is decoded here (`ClientAnswer`), so none is typed. */
type ClientReply = ReturnType<ClientCall>

type WithChallenge = { readonly fetchOptions?: { readonly headers: R.ReadonlyRecord<string, string> } }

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
      readonly fetchOptions: { readonly signal: AbortSignal }
    }) => ClientReply
  }
}

/** One call of the client: its Promise taken in here, its answer decoded, an error in it a `BetterAuthRefused`. */
const asked = Effect.fnUntraced(function* (call: ClientCall): Effect.fn.Return<void, BetterAuthRefused> {
  const answer = yield* Effect.tryPromise({ try: call, catch: BetterAuthRefused.unanswered })
  const { error } = yield* ClientAnswer.decodeUnknownEffect(answer).pipe(Effect.mapError(BetterAuthRefused.unanswered))
  if (O.isSome(error)) return yield* error.value
})

/** A one-time code sent to an address, to sign in with or to verify the address, through the client `load` fetches. */
const sentCode = <NotLoaded>(input: {
  readonly load: Effect.Effect<BrowserClient, NotLoaded>
  readonly email: Redacted.Redacted<string>
  readonly type: Parameters<BrowserClient["emailOtp"]["sendVerificationOtp"]>[0]["type"]
}): Effect.Effect<void, BetterAuthRefused | NotLoaded> =>
  Effect.all([input.load, challengeOptions], { concurrency: 1 }).pipe(
    Effect.flatMap(([client, options]) =>
      asked(() =>
        client.emailOtp.sendVerificationOtp({ email: Redacted.value(input.email), type: input.type, ...options })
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
  /** Signs in with an email and a password: Better Auth sets the session cookie. */
  readonly signIn: (credentials: Credentials) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
  /** Signs in with a member's claimed username and existing password. */
  readonly signInUsername: (credentials: {
    readonly username: Redacted.Redacted<string>
    readonly password: Redacted.Redacted<string>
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
  /** Exchanges the code for a browser session. */
  readonly redeemCode: (input: {
    readonly email: Redacted.Redacted<string>
    readonly code: Redacted.Redacted<string>
  }) => Effect.Effect<void, BetterAuthRefused | NotLoaded>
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
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.signIn.email({
        email: Redacted.value(email),
        password: Redacted.value(password),
        ...options
      })
    )
  }),
  signInUsername: Effect.fn("BetterAuthClient.signInUsername")(function* ({
    username,
    password
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    yield* asked(() =>
      client.signIn.username({ username: Redacted.value(username), password: Redacted.value(password), ...options })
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
  requestCode: Effect.fn("BetterAuthClient.requestCode")((email) => sentCode({ load, email, type: "sign-in" })),
  redeemCode: Effect.fn("BetterAuthClient.redeemCode")(function* ({
    email,
    code
  }): Effect.fn.Return<void, BetterAuthRefused | NotLoaded> {
    const client = yield* load
    const options = yield* challengeOptions
    return yield* asked(() =>
      client.signIn.emailOtp({ email: Redacted.value(email), otp: Redacted.value(code), ...options })
    )
  }),
  requestVerification: Effect.fn("BetterAuthClient.requestVerification")((email) =>
    sentCode({ load, email, type: "email-verification" })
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
    return yield* asked(() => client.emailOtp.requestPasswordReset({ email: Redacted.value(email), ...options }))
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
      return yield* asked((signal) => client.organization.setActive({ organizationId, fetchOptions: { signal } }))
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
 * Start Google or Microsoft sign-in in the browser. The server decides whether that provider is configured.
 *
 * @category programs
 */
export const signInSocial = (provider: SocialProviderName) =>
  browserModule.pipe(
    Effect.flatMap(({ socialSignIn }) =>
      asked(() => socialSignIn.start({ provider, callbackURL: "/", errorCallbackURL: "/" })).pipe(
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
 * Add, list and remove the current member's passkeys, or initiate a WebAuthn sign-in on this origin.
 *
 * @category programs
 */
export const memberPasskeys = {
  add: (name: string) => browserModule.pipe(Effect.flatMap(({ passkeys }) => asked(() => passkeys.add({ name })))),
  signIn: browserModule.pipe(Effect.flatMap(({ passkeys }) => asked(() => passkeys.signIn()))),
  remove: (id: string) => browserModule.pipe(Effect.flatMap(({ passkeys }) => asked(() => passkeys.remove({ id })))),
  list: browserModule.pipe(
    Effect.flatMap(({ passkeys }) =>
      Effect.tryPromise({ try: () => passkeys.list(), catch: BetterAuthRefused.unanswered })
    ),
    Effect.flatMap((answer) =>
      PasskeyListAnswer.decodeUnknownEffect(answer).pipe(Effect.mapError(BetterAuthRefused.unanswered))
    ),
    Effect.map(({ data }) => data)
  )
}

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
