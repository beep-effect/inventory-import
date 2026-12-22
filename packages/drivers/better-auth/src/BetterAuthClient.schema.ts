/**
 * What the browser sends Better Auth and what Better Auth answers, for the five things a person does there: sign in,
 * make an account, sign out, make an organization, and choose the organization to work in.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Cookies from "effect/http/Cookies"

import { Email } from "@beep/schema/Email"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The managed widget response for a single sign-in request.
 *
 * @category services
 */
export const ChallengeResponse = Context.Reference<O.Option<Redacted.Redacted<string>>>($I.id("ChallengeResponse"), {
  defaultValue: O.none
})

/**
 * Text a person typed into a form, sent as it is: Better Auth checks and bounds it on the server, and its refusal
 * carries a code the app turns into its own sentence, which a check here could not give.
 */
const Typed = S.String

/**
 * An email and its password, as typed on the sign-in form
 *
 * **Details**
 *
 * An email and its password, as typed.
 *
 * @see {@link Credentials.Encoded} for the `email` and `password` fields
 * @category models
 */
export class Credentials extends S.Opaque<Credentials, { readonly brand: unique symbol }>()(
  S.Struct({
    email: Email.pipe(S.annotateKey({ description: "The email the account signs in with" })),
    password: S.RedactedFromValue(Typed).pipe(S.annotateKey({ description: "The password as typed, never logged" }))
  }).pipe($I.annotate("Credentials", { description: "An email and its password, as typed on the sign-in form" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeResult = S.decodeResult(this)

  /** The sign-in request as JSON text. */
  static readonly FromJson = this.pipe(
    S.fromJsonString,
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

export declare namespace Credentials {
  /**
   * The sign-in form's email and password as strings.
   *
   * @see {@link Credentials} for the schema that checks the `email` and `password` fields
   * @category models
   */
  export interface Encoded {
    readonly email: string
    readonly password: string
  }
}

/**
 * A new account, as typed on the sign-up form
 *
 * **Details**
 *
 * A new account: the person's name, and the email and password it will sign in with.
 *
 * @see {@link NewAccount.Encoded} for fields such as `name` and `email`
 * @category models
 */
export class NewAccount extends S.Opaque<NewAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    name: Typed.pipe(S.annotateKey({ description: "The person's name, shown beside what they do" })),
    email: Email.pipe(S.annotateKey({ description: "The email the account will sign in with" })),
    password: S.RedactedFromValue(Typed).pipe(S.annotateKey({ description: "The password as typed, never logged" }))
  }).pipe($I.annotate("NewAccount", { description: "A new account, as typed on the sign-up form" }))
) {
  static readonly decodeResult = S.decodeResult(this)

  /** The sign-up request as JSON text. */
  static readonly FromJson = this.pipe(
    S.fromJsonString,
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

export declare namespace NewAccount {
  /**
   * The account name, email and password as strings.
   *
   * @see {@link NewAccount} for the schema that checks fields such as `name` and `email`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly email: string
    readonly password: string
  }
}

/**
 * A new organization the signed-in person will run
 *
 * **Details**
 *
 * A new organization: its name, and the slug the organization plugin requires.
 *
 * @see {@link NewOrganization.Encoded} for the `name` and `slug` fields
 * @category models
 */
export class NewOrganization extends S.Opaque<NewOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    name: Typed.pipe(S.annotateKey({ description: "The organization's name, as typed" })),
    slug: Typed.pipe(S.annotateKey({ description: "Its unique slug: lowercase words joined by hyphens" }))
  }).pipe($I.annotate("NewOrganization", { description: "A new organization the signed-in person will run" }))
) {}

export declare namespace NewOrganization {
  /**
   * The organization's name and slug as strings.
   *
   * @see {@link NewOrganization} for the schema that checks the `name` and `slug` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly slug: string
  }
}

/**
 * Better Auth did not do what the browser asked
 *
 * **Details**
 *
 * Better Auth did not do what the browser asked. `status` is the refusal's HTTP status, none when no answer came (the
 * network, or an answer that could not be read); `sentence` is Better Auth's own message ("Invalid email or password"),
 * when it gave one. A screen uses Better Auth's machine-readable `code`, when present, to choose the app's wording.
 *
 * decision: 2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload
 *
 * @see {@link BetterAuthRefused.Encoded} for fields such as `_tag` and `status`
 * @category errors
 */
export class BetterAuthRefused extends S.TaggedError<BetterAuthRefused, { readonly brand: unique symbol }>(
  $I.id("BetterAuthRefused")
)(
  "BetterAuthRefused",
  {
    status: S.Option(S.Int).pipe(S.annotateKey({ description: "The refusal's HTTP status. None: no answer came" })),
    code: S.String.pipe(
      S.annotateKey({ description: "Better Auth's error code, if any" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    sentence: S.Option(S.String).pipe(
      S.annotateKey({ description: "Better Auth's own message, if any: the provider's text, not the app's words" })
    ),
    retryAfter: S.Int.pipe(
      S.annotateKey({
        description: "Seconds until Better Auth takes the request again (its X-Retry-After), when it refused too many"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Better Auth did not do what the browser asked"
  }
) {
  static readonly is = S.is(this)

  /** The request yielded no readable reply with a status or message. */
  static readonly unanswered = () => BetterAuthRefused.make({ status: O.none(), sentence: O.none() })
}

/**
 * Better Auth asks for a sign-in less than a day old before it does this
 *
 * **Details**
 *
 * Not a refusal: the person proves it is them again (`SESSION_NOT_FRESH`) and the same action is tried again. A screen
 * opens the fresh sign-in prompt over the page; the page and the browser's other accounts stay as they were.
 *
 * decision: 2026-12-16-the-driver-adds-outcomes-beside-its-refusals
 *
 * @see {@link FreshSignInNeeded.Encoded} for the tag that requests another sign-in
 * @category errors
 */
export class FreshSignInNeeded extends S.TaggedError<FreshSignInNeeded, { readonly brand: unique symbol }>(
  $I.id("FreshSignInNeeded")
)("FreshSignInNeeded", {}, { description: "Better Auth asks for a sign-in less than a day old before it does this" }) {
  static readonly is = S.is(this)
}

export declare namespace FreshSignInNeeded {
  /**
   * Only the tag is stored.
   *
   * @see {@link FreshSignInNeeded} for the schema that checks the tag that requests another sign-in
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FreshSignInNeeded"
  }
}

/**
 * The person closed a prompt the browser or the page opened, so nothing was done
 *
 * **Details**
 *
 * Not a refusal: a passkey's prompt dismissed (`AUTH_CANCELLED`), or the fresh sign-in prompt closed. A screen says
 * nothing and leaves the page as it was.
 *
 * decision: 2026-12-16-the-driver-adds-outcomes-beside-its-refusals
 *
 * @see {@link PromptCancelled.Encoded} for the tag sent when the person dismisses a prompt
 * @category errors
 */
export class PromptCancelled extends S.TaggedError<PromptCancelled, { readonly brand: unique symbol }>(
  $I.id("PromptCancelled")
)(
  "PromptCancelled",
  {},
  { description: "The person closed a prompt the browser or the page opened, so nothing was done" }
) {
  static readonly is = S.is(this)
}

export declare namespace PromptCancelled {
  /**
   * Only the tag is stored.
   *
   * @see {@link PromptCancelled} for the schema that checks the tag sent when the person dismisses a prompt
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PromptCancelled"
  }
}

/**
 * The refusal codes that are no refusal: the flow goes on another way
 *
 * **Details**
 *
 * `SESSION_NOT_FRESH` asks for a fresh sign-in; `AUTH_CANCELLED` is a passkey prompt the person closed.
 *
 * @see {@link OutcomeCode.Encoded} for the server codes for freshness and cancellation
 * @category models
 */
// literal-case: Better Auth's error codes, as its answers carry them
export const OutcomeCode = LiteralKit(["SESSION_NOT_FRESH", "AUTH_CANCELLED"]).pipe(
  $I.annotate("OutcomeCode", { description: "The refusal codes that are no refusal: the flow goes on another way" }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type OutcomeCode = typeof OutcomeCode.Type

export declare namespace OutcomeCode {
  /**
   * The code as Better Auth writes it.
   *
   * @see {@link OutcomeCode} for the schema that checks the server codes for freshness and cancellation
   * @category models
   */
  export type Encoded = "SESSION_NOT_FRESH" | "AUTH_CANCELLED"
}

/**
 * A second way Better Auth offers an account after its password, by the two-factor plugin's name
 *
 * **Details**
 *
 * `totp` is an authenticator app's code (its recovery codes come with it); `otp` is a code sent by mail. A name not
 * listed is dropped, so the step offers only what the page can show.
 *
 * @see {@link SecondFactorMethod.Encoded} for the method names advertised by the second-factor challenge
 * @category models
 */
// literal-case: Better Auth's names for its second-factor methods
export const SecondFactorMethod = LiteralKit(["totp", "otp"]).pipe(
  $I.annotate("SecondFactorMethod", {
    description: "A second way Better Auth offers an account after its password, by the two-factor plugin's name"
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type SecondFactorMethod = typeof SecondFactorMethod.Type

export declare namespace SecondFactorMethod {
  /**
   * The method name Better Auth sends.
   *
   * @see {@link SecondFactorMethod} for the schema that checks the method names advertised by the second-factor challenge
   * @category models
   */
  export type Encoded = "totp" | "otp"
}

/**
 * What the person types at the second step: their authenticator's code, or one of their recovery codes
 *
 * @see {@link SecondFactorProof.Encoded} for the proof choices for an authenticator or recovery code
 * @category models
 */
export const SecondFactorProof = LiteralKit(["Authenticator", "RecoveryCode"]).pipe(
  $I.annotate("SecondFactorProof", {
    description: "What the person types at the second step: their authenticator's code, or one of their recovery codes"
  })
)

export type SecondFactorProof = typeof SecondFactorProof.Type

export declare namespace SecondFactorProof {
  /**
   * The proof's name.
   *
   * @see {@link SecondFactorProof} for the schema that checks the proof choices for an authenticator or recovery code
   * @category models
   */
  export type Encoded = "Authenticator" | "RecoveryCode"
}

/**
 * How a sign-in with a password ended: signed in, or a second factor is asked before the session is made
 *
 * **Details**
 *
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
 *
 * @see {@link SignInOutcome.Encoded} for the reply fields for a completed sign-in or a pending challenge
 * @category models
 */
export const SignInOutcome = S.TaggedUnion({
  SignedIn: {},
  SecondFactorAsked: {
    methods: S.Array(SecondFactorMethod).pipe(
      S.annotateKey({ description: "The second ways this account has, as Better Auth listed them" })
    )
  }
}).pipe(
  $I.annotate("SignInOutcome", {
    description:
      "How a sign-in with a password ended: signed in, or a second factor is asked before the session is made"
  })
)

export type SignInOutcome = typeof SignInOutcome.Type

export declare namespace SignInOutcome {
  /**
   * The outcome as stored.
   *
   * @see {@link SignInOutcome} for the schema that checks the reply fields for a completed sign-in or a pending challenge
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "SignedIn" }
    | { readonly _tag: "SecondFactorAsked"; readonly methods: ReadonlyArray<SecondFactorMethod.Encoded> }
}

/**
 * Better Auth's browser client could not be fetched
 *
 * **Details**
 *
 * Better Auth's browser client could not be fetched: after a deploy, the page asks for a chunk of its code that is no
 * longer served. The screen says a newer version is available and offers Reload. `cause` retains the import rejection
 * for the browser log.
 *
 * decision: 2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload
 *
 * @see {@link BetterAuthClientNotLoaded.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class BetterAuthClientNotLoaded extends S.TaggedError<
  BetterAuthClientNotLoaded,
  { readonly brand: unique symbol }
>($I.id("BetterAuthClientNotLoaded"))(
  "BetterAuthClientNotLoaded",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "What the browser rejected the import of the client with" })
    )
  },
  {
    description: "Better Auth's browser client could not be fetched"
  }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => BetterAuthClientNotLoaded.make({ cause })

  static readonly is = S.is(this)
}

export declare namespace BetterAuthClientNotLoaded {
  /**
   * The serialized cause of the rejected browser import.
   *
   * @see {@link BetterAuthClientNotLoaded} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BetterAuthClientNotLoaded"
    readonly cause: S.Json
  }
}

export declare namespace BetterAuthRefused {
  /**
   * The refusal's optional HTTP status, code and message.
   *
   * @see {@link BetterAuthRefused} for the schema that checks fields such as `_tag` and `status`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BetterAuthRefused"
    readonly status: O.Option<number>
    readonly code?: string
    readonly sentence: O.Option<string>
    readonly retryAfter?: number
  }
}

/**
 * Whether Better Auth did what the browser asked
 *
 * **Details**
 *
 * The part of the client's answer this driver reads: no error, or the error's HTTP status, code and sentence.
 * Whatever else is in it (the session, the user, the organization) is ignored: who is signed in is asked of the app.
 *
 * @see {@link ClientAnswer.Encoded} for the `error` field
 * @category models
 */
export class ClientAnswer extends S.Opaque<ClientAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.OptionFromNullOr(
      S.Struct({
        status: S.Int.pipe(S.annotateKey({ description: "The HTTP status of the refusal (429: too many attempts)" })),
        code: S.UndefinedOr(S.String).pipe(
          S.annotateKey({ description: "Better Auth's error code, when it gives one" }),
          S.optionalKey,
          S.decodeTo(S.Option(S.String), SchemaTransformation.optionFromOptional<string>()),
          S.catchDecoding(() => Effect.succeedSome(O.none<string>()))
        ),
        message: S.UndefinedOr(S.String).pipe(
          S.annotateKey({
            description: "Better Auth's own message, when it has one: the provider's text, not the app's words"
          }),
          S.optionalKey,
          S.decodeTo(S.Option(S.String), SchemaTransformation.optionFromOptional<string>())
        )
      }).pipe(
        S.decodeTo(S.toType(BetterAuthRefused), {
          decode: SchemaGetter.transform(({ status, code, message }) =>
            BetterAuthRefused.make({ status: O.some(status), code, sentence: message })
          ),
          encode: SchemaGetter.transformEffect((refused: BetterAuthRefused) =>
            Effect.fromOption(
              O.map(refused.status, (status) => ({ status, code: refused.code, message: refused.sentence })),
              () => new SchemaIssue.InvalidValue({ message: "a refusal with no answer is no answer of Better Auth's" })
            )
          )
        })
      )
    ).pipe(S.annotateKey({ description: "The refusal, or none when Better Auth did what was asked" }))
  }).pipe($I.annotate("ClientAnswer", { description: "Whether Better Auth did what the browser asked" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ClientAnswer {
  /**
   * A nullable SDK error with its status and optional code and message.
   *
   * @see {@link ClientAnswer} for the schema that checks the `error` field
   * @category models
   */
  export interface Encoded {
    readonly error: {
      readonly status: number
      readonly code?: string | undefined
      readonly message?: string | undefined
    } | null
  }
}

/**
 * A way of signing in, by the name Better Auth's Last Login Method plugin gives it
 *
 * **Details**
 *
 * Email-and-password sign-in and sign-up use `email`. An emailed code uses `email-otp`. Google, Microsoft and Discord use the
 * provider ids defined by {@link SocialProviderName}. The names are the plugin's own (`defaultResolveMethod` at v1.7.29). A name not listed decodes to none,
 * so a cookie written by a method the page does not offer marks nothing.
 *
 * @see {@link LoginMethod.Encoded} for the input alternatives including `"email"` and `"email-otp"`
 * @category models
 */
// literal-case: Better Auth's names for its sign-in methods
export const LoginMethod = LiteralKit(["email", "email-otp", "google", "microsoft", "discord"]).pipe(
  $I.annotate("LoginMethod", {
    description: "A way of signing in, by the name Better Auth's Last Login Method plugin gives it"
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type LoginMethod = typeof LoginMethod.Type

export declare namespace LoginMethod {
  /**
   * The method name stored in the browser cookie.
   *
   * @see {@link LoginMethod} for the schema that distinguishes the cases including `"email"` and `"email-otp"`
   * @category models
   */
  export type Encoded = "email" | "email-otp" | "google" | "microsoft" | "discord"
}

/**
 * A social provider the sign-in page can start, by Better Auth's provider id
 *
 * **Details**
 *
 * The server decides whether the provider is configured; the page offers only the ones it published.
 *
 * @see {@link SocialProviderName.Encoded} for the input alternatives including `"google"` and `"microsoft"`
 * @category models
 */
// literal-case: Better Auth's provider ids, sent to its social sign-in as written
export const SocialProviderName = LiteralKit(["google", "microsoft", "discord"]).pipe(
  $I.annotate("SocialProviderName", {
    description: "A social provider the sign-in page can start, by Better Auth's provider id"
  })
)

export type SocialProviderName = typeof SocialProviderName.Type

export declare namespace SocialProviderName {
  /**
   * The provider id Better Auth's social sign-in takes.
   *
   * @see {@link SocialProviderName} for the schema that distinguishes the cases including `"google"` and `"microsoft"`
   * @category models
   */
  export type Encoded = "google" | "microsoft" | "discord"
}

/**
 * The cookie that carries the last sign-in method: under the app's cookie prefix (`inventory`, the session cookie's),
 * readable by the page, never `HttpOnly`. It holds a method's name only, never who signed in.
 *
 * **Details**
 *
 * The server plugin and the signed-out page share this name. Better Auth's own default
 * (`better-auth.last_used_login_method`) ignores the cookie prefix.
 *
 * @category constants
 */
export const lastLoginMethodCookie = "inventory.last_login_method"

/**
 * Reads the method hint from a browser cookie header before the sign-in client loads.
 *
 * @category converting
 */
export const readLastLoginMethod = (header: string): O.Option<LoginMethod> =>
  O.flatMap(R.get(Cookies.parseHeader(header), lastLoginMethodCookie), LoginMethod.decodeUnknownOption)

/**
 * An active session on one of the signed-in member's devices
 *
 * @see {@link AccountSession.Encoded} for the session identifier, device, timestamps and redacted token
 * @category models
 */
export class AccountSession extends S.Opaque<AccountSession, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.annotateKey({ description: "Better Auth's public identifier for this session" }),
    token: S.RedactedFromValue(S.NonEmptyString).annotateKey({
      description: "The credential needed to revoke this session"
    }),
    device: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The browser's reported user agent, when available" }),
      S.OptionFromOptionalNullOr
    ),
    updatedAt: S.DateTimeUtcFromDate.annotateKey({ description: "When Better Auth last updated this session" }),
    expiresAt: S.DateTimeUtcFromDate.annotateKey({ description: "When this session expires" }),
    current: S.Boolean.annotateKey({ description: "Whether this browser is using this session" })
  }).pipe($I.annotate("AccountSession", { description: "An active session on one of the signed-in member's devices" }))
) {}
export declare namespace AccountSession {
  /**
   * The session identifier, device, timestamps and redacted token.
   *
   * @see {@link AccountSession} for the schema that checks the session identifier, device, timestamps and redacted token
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly token: string
    readonly device?: string | null | undefined
    readonly updatedAt: Date
    readonly expiresAt: Date
    readonly current: boolean
  }
}

/**
 * A consent the signed-in member can revoke
 *
 * @see {@link ConsentedApp.Encoded} for the grant identifier, client details and authorized scopes
 * @category models
 */
export class ConsentedApp extends S.Opaque<ConsentedApp, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.annotateKey({ description: "The identifier of this consent" }),
    clientId: S.NonEmptyString.annotateKey({ description: "The OAuth client's public identifier" }),
    name: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The app's public display name, when available" }),
      S.OptionFromOptionalNullOr
    ),
    scopes: S.Array(S.NonEmptyString.annotateKey({ description: "One permission granted to the app" })).annotateKey({
      description: "The permissions the member granted"
    }),
    referenceId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The organization the consent covers, when present" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annotate("ConsentedApp", { description: "A consent the signed-in member can revoke" }))
) {}
export declare namespace ConsentedApp {
  /**
   * The grant identifier, client details and authorized scopes.
   *
   * @see {@link ConsentedApp} for the schema that checks the grant identifier, client details and authorized scopes
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly clientId: string
    readonly name?: string | null | undefined
    readonly scopes: ReadonlyArray<string>
    readonly referenceId?: string | null | undefined
  }
}

/**
 * The signed-in member's authenticator enrollment status and proof options
 *
 * @see {@link AuthenticatorStatus.Encoded} for the account and its available enrollment methods
 * @category models
 */
export class AuthenticatorStatus extends S.Opaque<AuthenticatorStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    enabled: S.Boolean.annotateKey({ description: "Whether the member has an active authenticator" }),
    hasPassword: S.Boolean.annotateKey({ description: "Whether the member proves enrollment with a password" }),
    email: Email.annotateKey({ description: "The member's address for email proof" }),
    userId: S.NonEmptyString.annotateKey({ description: "The active Better Auth user ID for account binding" })
  }).pipe(
    $I.annotate("AuthenticatorStatus", {
      description: "The signed-in member's authenticator enrollment status and proof options"
    })
  )
) {}
export declare namespace AuthenticatorStatus {
  /**
   * The account and its available enrollment methods.
   *
   * @see {@link AuthenticatorStatus} for the schema that checks the account and its available enrollment methods
   * @category models
   */
  export interface Encoded {
    readonly enabled: boolean
    readonly hasPassword: boolean
    readonly email: string
    readonly userId: string
  }
}

/**
 * The one-time material shown while setting up an authenticator
 *
 * @see {@link AuthenticatorEnrollment.Encoded} for the private setup URI and one-time codes
 * @category models
 */
export class AuthenticatorEnrollment extends S.Opaque<AuthenticatorEnrollment, { readonly brand: unique symbol }>()(
  S.Struct({
    totpURI: S.RedactedFromValue(S.NonEmptyString).annotateKey({
      description: "The provisioning URI, including the authenticator secret"
    }),
    backupCodes: S.NonEmptyArray(
      S.RedactedFromValue(S.NonEmptyString).annotateKey({ description: "One secret recovery code" })
    ).annotateKey({ description: "The new set of recovery codes" })
  }).pipe(
    $I.annotate("AuthenticatorEnrollment", {
      description: "The one-time material shown while setting up an authenticator"
    })
  )
) {}
export declare namespace AuthenticatorEnrollment {
  /**
   * The private setup uri and one-time codes.
   *
   * @see {@link AuthenticatorEnrollment} for the schema that checks the private setup URI and one-time codes
   * @category models
   */
  export interface Encoded {
    readonly totpURI: string
    readonly backupCodes: readonly [string, ...ReadonlyArray<string>]
  }
}

/**
 * The code the issuing browser displays for handoff
 *
 * @see {@link HandoffCode.Encoded} for the private token the other browser submits.
 *
 * @category models
 */
export class HandoffCode extends S.Opaque<HandoffCode, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.NonEmptyString.pipe(S.RedactedFromValue, S.annotateKey({ description: "One-time browser handoff token" }))
  }).pipe($I.annotate("HandoffCode", { description: "The code the issuing browser displays for handoff" }))
) {}

export declare namespace HandoffCode {
  /**
   * The one-time code sent in the private JSON body.
   *
   * @see {@link HandoffCode} for how the token becomes a redacted value.
   * @category models
   */
  export interface Encoded {
    readonly token: string
  }
}
