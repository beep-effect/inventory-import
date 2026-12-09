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
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BetterAuthRefused"
    readonly status: O.Option<number>
    readonly code?: string
    readonly sentence: O.Option<string>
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
 * Email-and-password sign-in and sign-up use `email`. An emailed code uses `email-otp`. Google and Microsoft use the
 * provider ids. The names are the plugin's own (`defaultResolveMethod` at v1.7.29). A name not listed decodes to none,
 * so a cookie written by a method the page does not offer marks nothing.
 *
 * @category models
 */
// literal-case: Better Auth's names for its sign-in methods
export const LoginMethod = LiteralKit(["email", "email-otp", "google", "microsoft"]).pipe(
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
   * @category models
   */
  export type Encoded = "email" | "email-otp" | "google" | "microsoft"
}

/**
 * A social provider the sign-in page can start, by Better Auth's provider id
 *
 * **Details**
 *
 * The server decides whether the provider is configured; the page offers only the ones it published.
 *
 * @category models
 */
// literal-case: Better Auth's provider ids, sent to its social sign-in as written
export const SocialProviderName = LiteralKit(["google", "microsoft"]).pipe(
  $I.annotate("SocialProviderName", {
    description: "A social provider the sign-in page can start, by Better Auth's provider id"
  })
)

export type SocialProviderName = typeof SocialProviderName.Type

export declare namespace SocialProviderName {
  /**
   * The provider id Better Auth's social sign-in takes.
   *
   * @category models
   */
  export type Encoded = "google" | "microsoft"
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
