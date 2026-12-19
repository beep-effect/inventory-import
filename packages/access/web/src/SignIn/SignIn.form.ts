/**
 * {@link SignInForm} and {@link SignUpForm} share an email field that strips newlines. Sign-up also asks for
 * a name, a new password and, on self-service hosts, an organization. {@link SignUpFieldRefused} marks a
 * duplicate email or breached password on its field. {@link SignInRefused} reports wrong credentials on the form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, flow, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import type { BetterAuthRefused, SecondFactorMethod } from "@beep/better-auth/ClientSchema"
import { Credentials, NewAccount, NewOrganization, SignInOutcome } from "@beep/better-auth/ClientSchema"
import * as English from "@beep/locale/English"
import { formIssueFormatterWith } from "@beep/locale/IssueWords"
import type { WordsShape } from "@beep/locale/Words"
import { Email } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils"

import { TypedUsername } from "@inventory/access-contract/Session/values/Username.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { sayError } from "@inventory/client/SayError.rules"

import { accessFormsWith } from "../Access/AccessForms.runtime.ts"
import { auth } from "../Access/Auth.browser.ts"
import { emailRefused } from "../Access/AuthWords.data.ts"
import { authSentence } from "../Access/AuthWords.rules.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import type { AuthStep } from "../Access/values/AuthStep.value.ts"
import { accountChangeCompleted } from "../Session/Session.atoms.ts"
import { $I } from "../internal/identity.ts"
import { organizationSlug } from "./OrganizationSlug.browser.ts"
import * as SignInState from "./SignIn.state.ts"
import { signInCard } from "./SignInCard.atoms.ts"
import { PasswordHint, passwordHintBook, signInBook } from "./SignInWords.catalog.ts"

/**
 * What the name box on {@link AccountSignUpForm} and {@link SignUpForm} says when it is empty.
 *
 * @category constants
 */
export const nameMissing = signInBook.en.NameMissing

/**
 * What the email box on {@link AccountSignUpForm} and {@link SignUpForm} says when it is empty.
 *
 * @category constants
 */
export const emailMissing = signInBook.en.EmailMissing

/**
 * What the password box on {@link SignInForm}, {@link AccountSignUpForm} or {@link SignUpForm} says when it is empty.
 *
 * @category constants
 */
export const passwordMissing = signInBook.en.PasswordMissing

/**
 * The fewest characters a new password may have: Better Auth's `minPasswordLength`, which the box said before.
 * {@link AccountSignUpForm} and {@link SignUpForm} check the new password against this minimum and show
 * {@link passwordShort} if the password is too short.
 *
 * @category constants
 */
export const shortestPassword = 12

/**
 * The message shown for a new password shorter than {@link shortestPassword} characters.
 * @category constants
 */
export const passwordShort = `Use at least ${shortestPassword} characters.`

/**
 * The message {@link OrganizationNameField} reports when the organization box is empty.
 *
 * @category constants
 */
export const organizationMissing = signInBook.en.OrganizationMissing

/**
 * An email box's value as the browser hands it over: newlines taken out, then the spaces at either end (the HTML
 * standard's value sanitization of `type="email"`), so what is checked and sent is what the box held before.
 */
const sanitized = flow(Str.replace(/[\r\n]/g, ""), Str.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, ""))

/**
 * Preserve the empty ({@link emailMissing}) and malformed ({@link emailRefused}) field messages while decoding
 * the normalized account email.
 */
const emailPresent = S.isNonEmpty({ message: emailMissing }).abort()
const emailAllowed = S.makeFilter((text: string) => O.isSome(S.decodeOption(Email)(text)), { message: emailRefused })
const BrowserEmail = S.String.check(emailPresent, emailAllowed).pipe(S.decodeTo(Email))

const BlankText = S.String.pipe(S.withConstructorDefault(Effect.succeed("")))

/** A name containing only spaces gets the same message as an empty box,
 * {@link nameMissing} for a person or {@link organizationMissing} for an organization. */
const personNamed = S.isNonEmpty({ message: nameMissing })
const organizationNamed = S.isNonEmpty({ message: organizationMissing })
const named = (present: typeof personNamed) =>
  BlankText.pipe(
    S.decodeTo(S.Trim.check(present), SchemaTransformation.transform({ decode: identity, encode: identity }))
  )

/**
 * An organization name with surrounding spaces removed and blank names refused.
 *
 * **Details**
 *
 * Sign-up and the first-organization page both say "Give the organization a name." ({@link organizationMissing})
 * if the field is blank.
 *
 * @see {@link OrganizationNameField.Encoded} for the organization name before trimming
 * @category models
 */
export const OrganizationNameField = named(organizationNamed).pipe(
  $I.annotate("OrganizationNameField", {
    description: "An organization name with surrounding spaces removed and blank names refused."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type OrganizationNameField = typeof OrganizationNameField.Type

export declare namespace OrganizationNameField {
  /**
   * The organization name as entered.
   *
   * @see {@link OrganizationNameField} for the schema that trims the name and rejects blank input
   * @category models
   */
  export type Encoded = string
}

const EmailField = BlankText.pipe(
  S.decodeTo(BrowserEmail, SchemaTransformation.transform({ decode: sanitized, encode: identity }))
)

/**
 * The prompt for an empty password sign-in identifier on {@link SignInForm}.
 *
 * @category constants
 */
export const identifierMissing = signInBook.en.IdentifierMissing

/**
 * The prompt {@link SignInForm} shows when a password sign-in identifier is neither an email
 * nor a valid {@link TypedUsername}.
 *
 * @category constants
 */
export const identifierRefused = signInBook.en.IdentifierRefused

const identifierPresent = S.isNonEmpty().abort()
const identifierAllowed = S.makeFilter(
  (entry: string) => O.isSome(TypedUsername.decodeOption(entry)) || O.isSome(S.decodeOption(Email)(entry))
)

const SignInIdentifier = BlankText.pipe(
  S.decodeTo(
    S.String.check(identifierPresent, identifierAllowed).pipe(
      S.decodeTo(S.Union([Email, S.RedactedFromValue(TypedUsername)]))
    ),
    SchemaTransformation.transform({ decode: sanitized, encode: identity })
  )
)

const passwordPresent = S.isNonEmpty({ message: passwordMissing })
const newPasswordPresent = passwordPresent.abort()
const longEnough = S.isMinLength(shortestPassword, { message: passwordShort })
const PasswordField = S.RedactedFromValue(BlankText.check(passwordPresent))

const NewPasswordField = S.RedactedFromValue(BlankText.check(newPasswordPresent, longEnough))

const accountFields = {
  name: named(personNamed).pipe(S.annotateKey({ description: "The person's name, as typed" })),
  email: EmailField.pipe(S.annotateKey({ description: "The email, as typed" })),
  password: NewPasswordField.pipe(S.annotateKey({ description: "The new password, as typed" }))
}

/**
 * The validated fields for making an account alone.
 *
 * @see {@link AccountSignUpForm.Encoded} for the typed field values.
 * @category models
 */
export class AccountSignUpForm extends S.Opaque<AccountSignUpForm, { readonly brand: unique symbol }>()(
  S.Struct(accountFields).pipe(
    $I.annotate("AccountSignUpForm", { description: "The validated fields for making an account alone." })
  )
) {}

export declare namespace AccountSignUpForm {
  /**
   * The name, email and password as entered before validation.
   *
   * @see {@link AccountSignUpForm} for the decoded form.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly email: string
    readonly password: string
  }
}

/**
 * The sign-in form's validated email or username and password
 *
 * **Details**
 *
 * The sign-in form's typed text decodes to either an email or a redacted {@link TypedUsername},
 * and to a redacted password.
 *
 * @see {@link SignInForm.Encoded} for the credentials as entered on the sign-in page
 * @category models
 */
export class SignInForm extends S.Opaque<SignInForm, { readonly brand: unique symbol }>()(
  S.Struct({
    email: SignInIdentifier.pipe(S.annotateKey({ description: "The email or username, as typed" })),
    password: PasswordField.pipe(S.annotateKey({ description: "The password, as typed" }))
  }).pipe($I.annotate("SignInForm", { description: "The sign-in form's validated email or username and password" }))
) {}

export declare namespace SignInForm {
  /**
   * What the sign-in form holds as typed.
   *
   * @see {@link SignInForm} for the schema that validates the email or username and password
   * @category models
   */
  export interface Encoded {
    readonly email: string
    readonly password: string
  }
}

/**
 * The sign-up form's four boxes, each read
 *
 * **Details**
 *
 * The form reads each box separately. It shares the three account fields with {@link AccountSignUpForm}
 * and uses {@link OrganizationNameField} for the organization the new account will run.
 *
 * @see {@link SignUpForm.Encoded} for the typed field values.
 * @category models
 */
export class SignUpForm extends S.Opaque<SignUpForm, { readonly brand: unique symbol }>()(
  S.Struct({
    ...accountFields,
    organization: OrganizationNameField.pipe(S.annotateKey({ description: "The new organization's name, as typed" }))
  }).pipe($I.annotate("SignUpForm", { description: "The sign-up form's four boxes, each read" }))
) {}

export declare namespace SignUpForm {
  /**
   * What the sign-up form holds as typed.
   *
   * @see {@link SignUpForm} for the decoded form.
   * @category models
   */
  export interface Encoded extends AccountSignUpForm.Encoded {
    readonly organization: string
  }
}

/**
 * Better Auth refused a sign-in or a sign-up, in the person's sentence.
 *
 * **Details**
 *
 * Better Auth did not sign the person in, make the account or make its organization. `reason` is the sentence the
 * person reads, the app's for the refusal's code ({@link authSentence}), said of the form.
 *
 * @see {@link SignInRefused.Encoded} for the refusal tag and the reason displayed on the form
 * @category errors
 */
export class SignInRefused extends S.TaggedError<SignInRefused, { readonly brand: unique symbol }>(
  $I.id("SignInRefused")
)(
  "SignInRefused",
  { reason: S.String },
  { description: "Better Auth refused a sign-in or a sign-up, in the person's sentence." }
) {}

export declare namespace SignInRefused {
  /**
   * The refusal tag and the reason shown on the sign-in form.
   *
   * @see {@link SignInRefused} for the schema that decodes a sign-in or sign-up refusal
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SignInRefused"
    readonly reason: string
  }
}

const FieldSentence = S.String.check(
  S.isPattern(/\S/, {
    title: "Nonblank field sentence",
    description: "Contains a non-whitespace character.",
    message: "Expected a nonblank sentence"
  })
).pipe($I.annotate("FieldSentence", { description: "A provider sentence with its original spacing." }))

/**
 * Better Auth refused a sign-up email or password.
 *
 * **Details**
 *
 * {@link RefusedBox} maps the refusal code to the field. {@link authSentence} supplies the reason shown beside it.
 *
 * @see {@link SignUpFieldRefused.Encoded} for the rejected field and the reason to show beside it
 * @category errors
 */
export class SignUpFieldRefused extends S.TaggedError<SignUpFieldRefused, { readonly brand: unique symbol }>(
  $I.id("SignUpFieldRefused")
)(
  "SignUpFieldRefused",
  {
    // literal-case: Better Auth field names.
    field: S.Literals(["email", "password"]).pipe(
      S.annotateKey({ description: "The sign-up box Better Auth refused" })
    ),
    reason: FieldSentence.pipe(S.annotateKey({ description: "The app's sentence for the refused box" }))
  },
  { description: "Better Auth refused a sign-up email or password." }
) {
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace SignUpFieldRefused {
  /**
   * The encoded refusal of a sign-up field.
   *
   * @see {@link SignUpFieldRefused} for the schema that decodes a field-specific sign-up refusal
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SignUpFieldRefused"
    // literal-case: Better Auth field names.
    readonly field: "email" | "password"
    readonly reason: string
  }
}

/** Converts a {@link BetterAuthRefused} into a {@link SignInRefused} with the message
 * {@link authSentence} selects for the requested {@link AuthStep}.
 * @category converting
 */
export const refusedOf =
  (step: AuthStep) =>
  (refused: BetterAuthRefused): SignInRefused =>
    SignInRefused.make({ reason: authSentence({ refused, step }) })

/**
 * The Better Auth codes that refuse one sign-up box, read as that box.
 *
 * **Details**
 *
 * A duplicate account's two codes refuse the email. The Have I Been Pwned plugin refuses the password.
 * The box becomes the `field` of a {@link SignUpFieldRefused}.
 *
 * @see {@link RefusedBox.Encoded} for the Better Auth codes that identify a rejected field
 * @category models
 */
// literal-case: Better Auth error codes and field names.
export const RefusedBox = S.Literals([
  "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
  "USER_ALREADY_EXISTS",
  "PASSWORD_COMPROMISED"
])
  .transform(["email", "email", "password"])
  .pipe(
    $I.annotate("RefusedBox", { description: "The Better Auth codes that refuse one sign-up box, read as that box." }),
    withStatics((schema) => ({
      decodeUnknownOption: S.decodeUnknownOption(schema)
    }))
  )

export type RefusedBox = typeof RefusedBox.Type

export declare namespace RefusedBox {
  /**
   * The Better Auth codes that name a box.
   *
   * @see {@link RefusedBox} for the schema that maps a refusal code to its sign-up field
   * @category models
   */
  // literal-case: Better Auth error codes.
  export type Encoded = "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" | "USER_ALREADY_EXISTS" | "PASSWORD_COMPROMISED"
}

/**
 * {@link RefusedBox} selects the sign-up field for a known code. Rate limits and other codes apply to the form.
 */
const signUpRefusedOf =
  (words: WordsShape) =>
  (refused: BetterAuthRefused): SignInRefused | SignUpFieldRefused =>
    O.contains(refused.status, 429)
      ? SignInRefused.make({ reason: authSentence({ refused, step: "SignUp", words }) })
      : refused.code.pipe(
          O.flatMap(RefusedBox.decodeUnknownOption),
          O.match({
            onNone: () => SignInRefused.make({ reason: authSentence({ refused, step: "SignUp", words }) }),
            onSome: (field) =>
              SignUpFieldRefused.make({ field, reason: authSentence({ refused, step: "SignUp", words }) })
          })
        )

/** After sign-in, {@link accountChangeCompleted} asks who is signed in again to determine the first screen. */
const askWhoIsSignedIn = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AtomRegistry.AtomRegistry> {
  const registry = yield* AtomRegistry.AtomRegistry
  registry.set(accountChangeCompleted, undefined)
})

/**
 * A correct password for an account with a second factor means {@link signInCard} moves to the step that asks for it.
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
 */
const askSecondFactor = Effect.fnUntraced(function* (
  methods: ReadonlyArray<SecondFactorMethod>
): Effect.fn.Return<void, never, AtomRegistry.AtomRegistry> {
  const registry = yield* AtomRegistry.AtomRegistry
  registry.set(signInCard, SignInState.Message.cases.SecondFactorAsked.make({ methods }))
})

const fieldLabels = [
  [identifierPresent, "IdentifierMissing"],
  [identifierAllowed, "IdentifierRefused"],
  [emailPresent, "EmailMissing"],
  [emailAllowed, "EmailRefused"],
  [personNamed, "NameMissing"],
  [organizationNamed, "OrganizationMissing"],
  [passwordPresent, "PasswordMissing"],
  [newPasswordPresent, "PasswordMissing"]
] as const

/**
 * Builds forms for {@link SignInForm}, {@link SignUpForm} and {@link AccountSignUpForm} with the page's
 * {@link BetterAuthClient} or a test double. Only success runs `signedIn`.
 * Each field shows errors on submission and then as the person types. {@link SignUpFieldRefused}
 * marks a duplicate email or breached password on its field. {@link SignInRefused} applies to the form.
 *
 * @category constructors
 */
export const makeSignInForms = (options: {
  readonly auth: BetterAuthClient<ChunkNotLoaded>
  readonly words: WordsShape
  readonly signedIn: Effect.Effect<void, never, AtomRegistry.AtomRegistry>
  readonly secondFactorAsked: (
    methods: ReadonlyArray<SecondFactorMethod>
  ) => Effect.Effect<void, never, AtomRegistry.AtomRegistry>
}) => {
  const say = options.words.say(signInBook)
  const accessForms = accessFormsWith(
    formIssueFormatterWith({
      words: options.words,
      fieldCheck: ({ filter }) => {
        if (filter === longEnough)
          return options.words.say(PasswordHint.cases.Short.make({ count: shortestPassword }), passwordHintBook)
        return O.match(
          A.findFirst(fieldLabels, ([check]) => check === filter),
          {
            onSome: ([, label]) => say(label),
            onNone: () => undefined
          }
        )
      }
    })
  )
  const signIn = Effect.fn("SignIn.signIn")(function* (
    fields: SignInForm
  ): Effect.fn.Return<void, SignInRefused | ChunkNotLoaded, AtomRegistry.AtomRegistry> {
    const entered = Redacted.value<string>(fields.email)
    const signIn = O.match(S.decodeOption(Email)(entered), {
      onSome: (email) => options.auth.signIn(Credentials.make({ email, password: fields.password })),
      onNone: () => options.auth.signInUsername({ username: fields.email, password: fields.password })
    })
    const outcome = yield* signIn.pipe(
      Effect.catchTag("BetterAuthRefused", (refused) =>
        Effect.fail(SignInRefused.make({ reason: authSentence({ refused, step: "SignIn", words: options.words }) }))
      )
    )
    yield* SignInOutcome.match(outcome, {
      SignedIn: () => options.signedIn,
      SecondFactorAsked: ({ methods }) => options.secondFactorAsked(methods)
    })
  })

  const makeAccount = ({ name, email, password }: Pick<AccountSignUpForm, "name" | "email" | "password">) =>
    options.auth
      .signUp(NewAccount.make({ name, email, password }))
      .pipe(Effect.catchTag("BetterAuthRefused", flow(signUpRefusedOf(options.words), Effect.fail)))

  const signUpAccount = (fields: AccountSignUpForm) =>
    makeAccount(fields).pipe(Effect.andThen(options.signedIn), Effect.withSpan("SignIn.signUpAccount"))

  const refused = {
    SignUpFieldRefused: (error: SignUpFieldRefused) => {
      sayError(error, { fields: {} })
      return [{ path: error.field, message: error.reason }]
    }
  }

  /** Makes the account, then its organization. The first Better Auth refusal ({@link SignUpFieldRefused}
   * or {@link SignInRefused}) ends sign-up at that step. */
  const signUp = Effect.fn("SignIn.signUp")(function* (
    account: SignUpForm
  ): Effect.fn.Return<void, SignInRefused | SignUpFieldRefused | ChunkNotLoaded, AtomRegistry.AtomRegistry> {
    const slug = yield* organizationSlug(account.organization)
    yield* makeAccount(account)
    yield* options.auth
      .createOrganization(NewOrganization.make({ name: account.organization, slug }))
      .pipe(Effect.catchTag("BetterAuthRefused", flow(refusedOf("CreateOrganization"), Effect.fail)))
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
      refused
    }),
    accountSignUpForm: accessForms.make({
      schema: AccountSignUpForm,
      submit: dual(2, (payload: AccountSignUpForm, _context: { readonly values: AccountSignUpForm.Encoded }) =>
        withPageContext(signUpAccount(payload))
      ),
      refused
    })
  }
}

/**
 * The forms built by {@link makeSignInForms} with the page's Better Auth client, {@link auth}.
 * On success, {@link accountChangeCompleted} refreshes the session.
 * @category constants
 */
export const { signInForm, signUpForm } = makeSignInForms({
  words: English.words,
  auth,
  signedIn: askWhoIsSignedIn(),
  secondFactorAsked: askSecondFactor
})

/**
 * Calls {@link makeSignInForms} with the reader's messages ({@link WordsShape}).
 * On success, {@link accountChangeCompleted} refreshes the session.
 * @category constructors
 */
export const signInFormsFor = (words: WordsShape) =>
  makeSignInForms({ words, auth, signedIn: askWhoIsSignedIn(), secondFactorAsked: askSecondFactor })
