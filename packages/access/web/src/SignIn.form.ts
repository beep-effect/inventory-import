/**
 * The sign-in page's two forms: signing in (an email and a password), and making an account with its organization (a
 * name, an email, a new password and the organization's name). The one thing a reader must not break: each box
 * refuses what the browser's own check refused before the forms moved here (`required`, `type="email"` and, for a new
 * password, `minLength` 12), no more and no less, which the parity tests hold, but for the one difference Benjamin
 * chose (a name of spaces only is refused). Sign-up puts a duplicate email or a breached password on its box.
 * "Invalid email or password" stays on the form, as do other refusals.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import { betterAuthClient } from "@beep/better-auth/Client"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { Credentials, NewAccount, NewOrganization } from "@beep/better-auth/ClientSchema"

import { sayError, sayRequestIssue } from "@inventory/client/SayError"
import { fieldCodec } from "@inventory/form/Form"

import { refreshSession } from "./Session.atoms.ts"
import { authSentence } from "./internal/authWords.ts"
import { accessForms } from "./internal/forms.ts"
import { $AccessWebId } from "./internal/identity.ts"
import { slugFor } from "./internal/organizationSlug.ts"

const $I = $AccessWebId.create("SignIn")

/** What the name box says when it is empty. */
export const nameMissing = "Give your name."

/** What the email box says when it is empty. */
export const emailMissing = "Give your email."

/**
 * What it says of an email the browser's own check did not take: the sentence the app says when a server refuses an
 * email, as Add person's box says it (Benjamin, 2026-11-29, "what a malformed email says in Add person").
 */
export const emailRefused = sayRequestIssue(["email"], { fields: {} })

/** What the password box says when it is empty. */
export const passwordMissing = "Give your password."

/** The fewest characters a new password may have: Better Auth's `minPasswordLength`, which the box said before. */
export const shortestPassword = 12

/** What the new password box says of one shorter than that. */
export const passwordShort = `Use at least ${shortestPassword} characters.`

/** What the organization box says when it is empty. */
export const organizationMissing = "Give the organization a name."

/**
 * An email box's value as the browser hands it over: newlines taken out, then the spaces at either end (the HTML
 * standard's value sanitization of `type="email"`), so what is checked and sent is what the box held before.
 */
const sanitized = flow(Str.replace(/[\r\n]/g, ""), Str.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, ""))

/**
 * An email as the HTML standard's `type="email"` takes one ("a valid email address"): the browser's check the box ran
 * before. Better Auth checks it again on the server.
 */
const BrowserEmail = S.String.check(
  S.isPattern(
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/
  )
).annotate({ description: "An email the browser's own check of an email box takes." })

const isBrowserEmail = S.is(BrowserEmail)

/** A box that may not be left empty, said in `missing` when it is; anything typed in it is sent as it is. */
const required = (missing: string) =>
  fieldCodec(S.String)({
    read: (typed) => (Str.isEmpty(typed) ? Result.fail(missing) : Result.succeed(typed)),
    show: identity
  })

const trimmed = S.decodeOption(S.Trim)

/**
 * A name a box must hold: one of spaces only is said as an empty box is (Benjamin, 2026-11-29, "a name of spaces only
 * at sign-up"), a change from the browser's `required`, on purpose. It is sent without the spaces around it, the same
 * name.
 */
const named = (missing: string) =>
  fieldCodec(S.String)({
    read: (typed) =>
      O.match(O.filter(trimmed(typed), Str.isNonEmpty), {
        onNone: () => Result.fail(missing),
        onSome: (name) => Result.succeed(name)
      }),
    show: identity
  })

/** The email, as typed: empty and not an email are two sentences; it is sent as the browser hands it over. */
export const EmailField = fieldCodec(S.String)({
  read: (typed) => {
    const email = sanitized(typed)
    return Str.isEmpty(email)
      ? Result.fail(emailMissing)
      : isBrowserEmail(email)
        ? Result.succeed(email)
        : Result.fail(emailRefused)
  },
  show: identity
})

/** The password of an account, as typed: only an empty one is refused here; Better Auth says whether it is right. */
export const PasswordField = required(passwordMissing)

/** A new password, as typed: empty, and shorter than `shortestPassword`, are two sentences. */
export const NewPasswordField = fieldCodec(S.String)({
  read: (typed) =>
    Str.isEmpty(typed)
      ? Result.fail(passwordMissing)
      : Str.length(typed) < shortestPassword
        ? Result.fail(passwordShort)
        : Result.succeed(typed),
  show: identity
})

/** What the sign-in form's two boxes hold, each read on its own. */
class SignInFields extends S.Opaque<SignInFields, { readonly brand: unique symbol }>()(
  S.Struct({
    email: EmailField.pipe($I.annoteKey("SignInFields.email", { description: "The email, as typed" })),
    password: PasswordField.pipe($I.annoteKey("SignInFields.password", { description: "The password, as typed" }))
  }).pipe($I.annoteSchema("SignInFields", { description: "The sign-in form's two boxes, each read" }))
) {}

/**
 * The sign-in form's boxes read into the `Credentials` Better Auth is sent. Its encoded side is what the form holds:
 * the email and the password as typed.
 */
export const SignInForm = SignInFields.pipe(
  S.decodeTo(
    Credentials,
    SchemaTransformation.transform({
      decode: (fields: SignInFields): Credentials.Encoded => ({ email: fields.email, password: fields.password }),
      encode: (sent: Credentials.Encoded): SignInFields => SignInFields.make(sent)
    })
  ),
  $I.annoteSchema("SignInForm", { description: "The sign-in form, read into the Credentials that are sent" })
)

/** The `Credentials` the sign-in form sends. */
export type SignInForm = typeof SignInForm.Type

/** What the sign-in form holds as typed. */
export declare namespace SignInForm {
  export interface Encoded {
    readonly email: string
    readonly password: string
  }
}

/** What the sign-up form's four boxes hold, each read on its own: the new account, and the organization it will run. */
export class SignUpForm extends S.Opaque<SignUpForm, { readonly brand: unique symbol }>()(
  S.Struct({
    name: named(nameMissing).pipe($I.annoteKey("SignUpForm.name", { description: "The person's name, as typed" })),
    email: EmailField.pipe($I.annoteKey("SignUpForm.email", { description: "The email, as typed" })),
    password: NewPasswordField.pipe($I.annoteKey("SignUpForm.password", { description: "The new password, as typed" })),
    organization: named(organizationMissing).pipe(
      $I.annoteKey("SignUpForm.organization", { description: "The new organization's name, as typed" })
    )
  }).pipe($I.annoteSchema("SignUpForm", { description: "The sign-up form's four boxes, each read" }))
) {}

/** What the sign-up form holds as typed. */
export declare namespace SignUpForm {
  export interface Encoded {
    readonly name: string
    readonly email: string
    readonly password: string
    readonly organization: string
  }
}

/**
 * Better Auth did not sign the person in, make the account or make its organization. `reason` is the sentence the
 * person reads, Better Auth's own or ours where it has none worth reading (`authSentence`), said of the form.
 */
export class SignInRefused extends S.TaggedError<SignInRefused, { readonly brand: unique symbol }>()(
  "SignInRefused",
  { reason: S.String },
  $I.annote("SignInRefused", { description: "Better Auth refused a sign-in or a sign-up, in the person's sentence." })
) {}

/** `SignInRefused` encoded. */
export declare namespace SignInRefused {
  export interface Encoded {
    readonly _tag: "SignInRefused"
    readonly reason: string
  }
}

/** Better Auth refused one box when making an account, in the sentence the person already reads. */
class SignUpFieldRefused extends S.TaggedError<SignUpFieldRefused, { readonly brand: unique symbol }>()(
  "SignUpFieldRefused",
  {
    field: S.Literals(["email", "password"]).pipe(
      S.annotateKey({ description: "The sign-up box Better Auth refused" })
    ),
    reason: S.String.pipe(S.annotateKey({ description: "Better Auth's sentence for the person" }))
  },
  $I.annote("SignUpFieldRefused", { description: "Better Auth refused a sign-up email or password." })
) {}

/** A refusal of Better Auth's in the person's sentence. */
const refusedOf = (refused: BetterAuthRefused): SignInRefused => SignInRefused.make({ reason: authSentence(refused) })

/** The codes Better Auth defines for a duplicate account and the Have I Been Pwned plugin's password refusal. */
const signUpRefusedOf = (refused: BetterAuthRefused): SignInRefused | SignUpFieldRefused => {
  const { status, code, sentence } = refused
  if (O.contains(status, 429) || O.isNone(sentence) || !O.exists(trimmed(sentence.value), Str.isNonEmpty))
    return refusedOf(refused)
  if (O.contains(code, "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") || O.contains(code, "USER_ALREADY_EXISTS")) {
    return SignUpFieldRefused.make({ field: "email", reason: sentence.value })
  }
  if (O.contains(code, "PASSWORD_COMPROMISED")) {
    return SignUpFieldRefused.make({ field: "password", reason: sentence.value })
  }
  return refusedOf(refused)
}

/** Asks who is signed in again, as the page does after any sign-in: the app's first screen follows the answer. */
const askWhoIsSignedIn = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AtomRegistry.AtomRegistry> {
  const registry = yield* AtomRegistry.AtomRegistry
  registry.set(refreshSession, undefined)
})

/**
 * The two forms on a Better Auth client: the page's, or a test's stand-in. `signedIn` runs once Better Auth has done
 * what was asked, never after a refusal. Each box shows its problem on its button, then as it is typed in. A
 * duplicate email or breached password at sign-up is said on its box. Other refusals are said of the form.
 */
export const makeSignInForms = (options: {
  readonly auth: BetterAuthClient
  readonly signedIn: Effect.Effect<void, never, AtomRegistry.AtomRegistry>
}) => {
  const signIn = Effect.fn("SignIn.signIn")(function* (
    credentials: Credentials
  ): Effect.fn.Return<void, SignInRefused, AtomRegistry.AtomRegistry> {
    yield* options.auth.signIn(credentials).pipe(Effect.mapError(refusedOf))
    yield* options.signedIn
  })

  /** Makes the account, then its organization: one Better Auth refused is the last step taken. */
  const signUp = Effect.fn("SignIn.signUp")(function* (
    account: SignUpForm
  ): Effect.fn.Return<void, SignInRefused | SignUpFieldRefused, AtomRegistry.AtomRegistry> {
    const slug = yield* slugFor(account.organization)
    yield* options.auth
      .signUp(NewAccount.make({ name: account.name, email: account.email, password: account.password }))
      .pipe(Effect.mapError(signUpRefusedOf))
    yield* options.auth
      .createOrganization(NewOrganization.make({ name: account.organization, slug }))
      .pipe(Effect.mapError(refusedOf))
    yield* options.signedIn
  })

  return {
    signInForm: accessForms.make({ schema: SignInForm, submit: signIn }),
    signUpForm: accessForms.make({
      schema: SignUpForm,
      submit: signUp,
      refused: {
        SignUpFieldRefused: (error) => {
          sayError(error, { fields: {} })
          return [{ path: error.field, message: error.reason }]
        }
      }
    })
  }
}

/** The page's two forms, on the page's Better Auth client; a good sign-in or sign-up asks who is signed in again. */
export const { signInForm, signUpForm } = makeSignInForms({ auth: betterAuthClient, signedIn: askWhoIsSignedIn() })
