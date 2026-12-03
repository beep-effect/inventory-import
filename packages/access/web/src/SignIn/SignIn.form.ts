/**
 * The sign-in page's two forms: signing in (an email and a password), and making an account with its organization (a
 * name, an email, a new password and the organization's name). The one thing a reader must not break: each box
 * refuses what the browser's own check refused before the forms moved here (`required` and, for a new password,
 * `minLength` 12), no more and no less, but for the differences Benjamin chose: a name of spaces only is refused, and
 * an email is read by the kit's rule the server reads it by, not the browser's `type="email"`, so `dana@localhost` is
 * refused at the box and capitals are lowered before sending. Sign-up puts a duplicate email or a breached password on its box.
 * A wrong email or password is said of the form, as are other refusals, each in the app's sentence for its code.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, flow, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { Credentials, NewAccount, NewOrganization } from "@beep/better-auth/ClientSchema"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { sayError, sayRequestIssue } from "@inventory/client/SayError.rules"

import { accessForms } from "../Access/AccessForms.runtime.ts"
import { auth } from "../Access/Auth.browser.ts"
import { authSentence } from "../Access/AuthWords.rules.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import type { AuthStep } from "../Access/values/AuthStep.value.ts"
import { refreshSession } from "../Session/Session.atoms.ts"
import { $AccessWebId } from "../internal/identity.ts"
import { organizationSlug } from "./OrganizationSlug.browser.ts"

const $I = $AccessWebId.create("SignIn")

/** What the name box says when it is empty. */
export const nameMissing = "Give your name."

/** What the email box says when it is empty. */
export const emailMissing = "Give your email."

/**
 * What it says of an email the kit's rule does not read: the sentence the app says when a server refuses an email,
 * as Add person's box says it (Benjamin, 2026-11-29, "what a malformed email says in Add person").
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
 * An email by the kit's rule, the one the server reads it by (decision "an email with no dot after the @ is refused
 * at the box"): empty is said as missing and stops there; anything the kit's `Email` does not read is said in the
 * one sentence the server's refusal gives, whatever the kit's own words were. Decoded to the contract's email, lower
 * case and held Redacted, so capitals are lowered before anything is sent.
 */
const TypedEmail = S.String.check(
  S.isNonEmpty({ message: emailMissing }).abort(),
  S.makeFilter((text: string) => (O.isSome(S.decodeOption(EmailToFind)(text)) ? true : emailRefused))
).pipe(
  S.decodeTo(EmailToFind),
  $I.annoteSchema("TypedEmail", { description: "An email the kit's rule reads, as typed in an email box." })
)

const BlankText = S.String.pipe(S.withConstructorDefault(Effect.succeed("")))

/** A name of spaces only gets the same sentence as an empty box. */
const named = (missing: string) =>
  BlankText.pipe(
    S.decodeTo(
      S.Trim.check(S.isNonEmpty({ message: missing })),
      SchemaTransformation.transform({ decode: identity, encode: identity })
    )
  )

/**
 * An organization's name as typed: the spaces at either end taken off, and empty or spaces only refused with "Give the
 * organization a name." Sign-up's box and the page that creates a first organization read it alike.
 */
export const OrganizationNameField = named(organizationMissing)

const EmailField = BlankText.pipe(
  S.decodeTo(TypedEmail, SchemaTransformation.transform({ decode: sanitized, encode: identity }))
)

const PasswordField = S.RedactedFromValue(BlankText.check(S.isNonEmpty({ message: passwordMissing })))

const NewPasswordField = S.RedactedFromValue(
  BlankText.check(
    S.isNonEmpty({ message: passwordMissing }).abort(),
    S.isMinLength(shortestPassword, { message: passwordShort })
  )
)

/** The sign-in form's typed text decodes to an email and a redacted password. */
export class SignInForm extends S.Opaque<SignInForm, { readonly brand: unique symbol }>()(
  S.Struct({
    email: EmailField.pipe($I.annoteKey("SignInForm.email", { description: "The email, as typed" })),
    password: PasswordField.pipe($I.annoteKey("SignInForm.password", { description: "The password, as typed" }))
  }).pipe($I.annoteSchema("SignInForm", { description: "The sign-in form's validated email and password" }))
) {
  /** The Better Auth credentials for this validated form. */
  static toCredentials(fields: SignInForm): Credentials {
    return Credentials.make({ email: fields.email, password: Redacted.value(fields.password) })
  }
}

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
    organization: OrganizationNameField.pipe(
      $I.annoteKey("SignUpForm.organization", { description: "The new organization's name, as typed" })
    )
  }).pipe($I.annoteSchema("SignUpForm", { description: "The sign-up form's four boxes, each read" }))
) {
  /** The Better Auth account for this validated form. */
  static toNewAccount(fields: SignUpForm): NewAccount {
    return NewAccount.make({ name: fields.name, email: fields.email, password: Redacted.value(fields.password) })
  }
}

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
 * person reads, the app's for the refusal's code (`authSentence`), said of the form.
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

const FieldSentence = S.String.check(
  S.isPattern(/\S/, {
    identifier: "NonblankFieldSentence",
    title: "Nonblank field sentence",
    description: "Contains a non-whitespace character.",
    message: "Expected a nonblank sentence"
  })
).pipe($I.annoteSchema("FieldSentence", { description: "A provider sentence with its original spacing." }))

/** Better Auth refused one box when making an account, in the app's sentence for its code. */
export class SignUpFieldRefused extends S.TaggedError<SignUpFieldRefused, { readonly brand: unique symbol }>()(
  "SignUpFieldRefused",
  {
    field: S.Literals(["email", "password"]).pipe(
      S.annotateKey({ description: "The sign-up box Better Auth refused" })
    ),
    reason: FieldSentence.pipe(S.annotateKey({ description: "The app's sentence for the refused box" }))
  },
  $I.annote("SignUpFieldRefused", { description: "Better Auth refused a sign-up email or password." })
) {}

/** The encoded refusal of a sign-up field. */
export declare namespace SignUpFieldRefused {
  export interface Encoded {
    readonly _tag: "SignUpFieldRefused"
    readonly field: "email" | "password"
    readonly reason: string
  }
}

/** A refusal of Better Auth's, of the step asked, in the person's sentence. */
export const refusedOf =
  (step: AuthStep) =>
  (refused: BetterAuthRefused): SignInRefused =>
    SignInRefused.make({ reason: authSentence({ refused, step }) })

/**
 * The Better Auth codes that refuse one sign-up box, read as that box: a duplicate account's two codes refuse the
 * email, and the Have I Been Pwned plugin's refuses the password.
 */
export const RefusedBox = S.Literals([
  "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
  "USER_ALREADY_EXISTS",
  "PASSWORD_COMPROMISED"
]).transform(["email", "email", "password"])

/** The sign-up box a refusal code names. */
export type RefusedBox = typeof RefusedBox.Type

/** The Better Auth codes that name a box. */
export declare namespace RefusedBox {
  export type Encoded = "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" | "USER_ALREADY_EXISTS" | "PASSWORD_COMPROMISED"
}

const refusedBox = S.decodeUnknownOption(RefusedBox)

/**
 * A sign-up refusal said on the box its code names, in the app's sentence for that code; one said of the form where too
 * many attempts were made or the code names no box.
 */
const signUpRefusedOf = (refused: BetterAuthRefused): SignInRefused | SignUpFieldRefused =>
  O.contains(refused.status, 429)
    ? refusedOf("sign-up")(refused)
    : O.match(O.flatMap(refused.code, refusedBox), {
        onNone: () => refusedOf("sign-up")(refused),
        onSome: (field) => SignUpFieldRefused.make({ field, reason: authSentence({ refused, step: "sign-up" }) })
      })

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
  readonly auth: BetterAuthClient<ChunkNotLoaded>
  readonly signedIn: Effect.Effect<void, never, AtomRegistry.AtomRegistry>
}) => {
  const signIn = Effect.fn("SignIn.signIn")(function* (
    fields: SignInForm
  ): Effect.fn.Return<void, SignInRefused | ChunkNotLoaded, AtomRegistry.AtomRegistry> {
    yield* options.auth
      .signIn(SignInForm.toCredentials(fields))
      .pipe(Effect.catchTag("BetterAuthRefused", flow(refusedOf("sign-in"), Effect.fail)))
    yield* options.signedIn
  })

  /** Makes the account, then its organization: one Better Auth refused is the last step taken. */
  const signUp = Effect.fn("SignIn.signUp")(function* (
    account: SignUpForm
  ): Effect.fn.Return<void, SignInRefused | SignUpFieldRefused | ChunkNotLoaded, AtomRegistry.AtomRegistry> {
    const slug = yield* organizationSlug(account.organization)
    yield* options.auth
      .signUp(SignUpForm.toNewAccount(account))
      .pipe(Effect.catchTag("BetterAuthRefused", flow(signUpRefusedOf, Effect.fail)))
    yield* options.auth
      .createOrganization(NewOrganization.make({ name: account.organization, slug }))
      .pipe(Effect.catchTag("BetterAuthRefused", flow(refusedOf("create-organization"), Effect.fail)))
    yield* options.signedIn
  })

  return {
    signInForm: accessForms.make({
      schema: SignInForm,
      submit: dual(2, (payload: SignInForm, _context: { readonly values: SignInForm.Encoded }) =>
        withPageContext(signIn(payload))
      )
    }),
    signUpForm: accessForms.make({
      schema: SignUpForm,
      submit: dual(2, (payload: SignUpForm, _context: { readonly values: SignUpForm.Encoded }) =>
        withPageContext(signUp(payload))
      ),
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
export const { signInForm, signUpForm } = makeSignInForms({ auth, signedIn: askWhoIsSignedIn() })
