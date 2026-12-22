/**
 * The sign-in page's two forms ({@link signInForm} and {@link signUpForm}) on Node: their blanks, their parity
 * with the browser's own check of each box (the rule the page ran before, `required`, `type="email"` and a new
 * password's `minLength`, which the forms' codecs replace), and Better Auth's refusals through a stand-in
 * {@link BetterAuthClient}, including the box marked and focused for a sign-up refusal.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { assert, describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as OtlpExporter from "effect/observability/OtlpExporter"
import * as OtlpLogger from "effect/observability/OtlpLogger"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestConsole from "effect/testing/TestConsole"
import * as TestSchema from "effect/testing/TestSchema"

import { FieldApi, FormApi } from "@tanstack/react-form"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import type { SecondFactorMethod } from "@beep/better-auth/ClientSchema"
import {
  BetterAuthRefused,
  Credentials,
  NewAccount,
  NewOrganization,
  SignInOutcome
} from "@beep/better-auth/ClientSchema"
import { installPageRuntime, pageRuntime } from "@beep/browser/PageRuntime"
import * as English from "@beep/locale/English"

import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { reportFormPress, submitForm } from "@inventory/access-web/Access/AccessForms.runtime"
import { emailRefused } from "@inventory/access-web/Access/AuthWords.data"
import { withPageContext } from "@inventory/access-web/Access/PageContext.runtime"
import { CreateOrganization } from "@inventory/access-web/SignIn/CreateOrganization.screen"
import { organizationSlugCodecs, slugFor } from "@inventory/access-web/SignIn/OrganizationSlug.browser"
import { createOrganization } from "@inventory/access-web/SignIn/SignIn.atoms"
import { readerSignInForms } from "@inventory/access-web/SignIn/SignIn.atoms"
import { SignIn } from "@inventory/access-web/SignIn/SignIn.screen"
import { SignInForms } from "@inventory/access-web/SignIn/SignInForms.component"
import { WaitForOrganization } from "@inventory/access-web/SignIn/WaitForOrganization.component"
import { OrganizationNameRefused } from "@inventory/access-web/SignIn/values/OrganizationNameRefused.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { plainSentence } from "@inventory/form/Form.rules"
import { drawnIn } from "@inventory/form/FormFocus.browser"
import { Problems, noProblems, saidOfForm } from "@inventory/form/values/Problems.value"
import { DisplayName } from "@inventory/kernel/Text"
import * as Buttons from "@inventory/ui/components/button"
import * as Cards from "@inventory/ui/components/card"
import * as Inputs from "@inventory/ui/components/input"

import {
  RefusedBox,
  SignInForm,
  SignInRefused,
  SignUpForm,
  emailMissing,
  identifierMissing,
  identifierRefused,
  makeSignInForms,
  nameMissing,
  organizationMissing,
  passwordMissing,
  passwordShort,
  signInForm,
  signUpForm
} from "../../src/SignIn/SignIn.form.ts"
import { refusalOf } from "../../src/SignIn/SignIn.rules.ts"
import { $I } from "../../src/internal/identity.ts"
import { makeRegistry, mount } from "../Fixtures.ts"

const { providerCreate, providerSignIn, providerPreload } = vi.hoisted(() => ({
  providerCreate: vi.fn<BetterAuthClient["createOrganization"]>(),
  providerSignIn: vi.fn<BetterAuthClient["signIn"]>(),
  providerPreload: vi.fn<() => Effect.Effect<void>>()
}))
vi.mock("@beep/better-auth/Client", () => ({
  makeSessionBrowser: () => ({}),
  makeDemoBrowser: () => ({}),
  betterAuthClient: {
    preload: Effect.suspend(() => providerPreload()),
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    verifySecondFactor: () => Effect.void,
    requestCode: () => Effect.void,
    redeemCode: () => Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    requestVerification: () => Effect.void,
    verifyEmail: () => Effect.void,
    requestPasswordReset: () => Effect.void,
    resetPassword: () => Effect.void,
    requestEmailChange: () => Effect.void,
    changeEmail: () => Effect.void,
    signIn: providerSignIn,
    signUp: () => Effect.void,
    signOut: Effect.void,
    setActiveOrganization: () => Effect.void,
    createOrganization: providerCreate
  } satisfies BetterAuthClient
}))

type PressFailure = Effect.Error<ReturnType<typeof submitForm>>

/** Builds {@link Problems} for individual fields without a form-wide error. */
const onBoxes = (fields: R.ReadonlyRecord<string, string>): Problems => Problems.make({ fields })

/** Builds valid {@link SignInForm} input, then applies the test’s field overrides. */
const signInTyped = (values: Partial<SignInForm.Encoded>): SignInForm.Encoded =>
  signInForm.blank({ email: "dana@example-works.test", password: "local-test-password", ...values })

/** Builds valid {@link SignUpForm} input, then applies the test’s field overrides. */
const signUpTyped = (values: Partial<SignUpForm.Encoded>): SignUpForm.Encoded =>
  signUpForm.blank({
    name: "Rosa Lindqvist",
    email: "rosa@lindqvist-tools.test",
    password: "a long new password",
    organization: "Lindqvist Tools",
    ...values
  })

describe("the forms open from their blanks", () => {
  it("opens both with every box empty, as the page did", () => {
    expect(signInForm.blank({})).toEqual({ email: "", password: "" })
    expect(signUpForm.blank({})).toEqual({ name: "", email: "", password: "", organization: "" })
  })
})

it.effect(
  "goes to the second factor, not signed in, when Better Auth asks for one after the password",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const opened = yield* page({
      signIn: Effect.succeed(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
    })
    yield* opened.forms.signInForm
      .run(signInTyped({}))
      .pipe(Effect.provideService(AtomRegistry.AtomRegistry, opened.registry), Effect.orDie)
    expect(opened.secondFactor).toEqual([["totp"]])
    expect(opened.signedIn.times).toBe(0)
  })
)

it.effect(
  "makes only the account and refreshes identity on an operator-led stage",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const opened = yield* page({})
    const form = opened.forms.accountSignUpForm
    expect(form.blank({})).toEqual({ name: "", email: "", password: "" })
    const values = form.blank({ name: " Rosa Lindqvist ", email: "rosa@example.test", password: "a long new password" })
    yield* form.run(values).pipe(Effect.provideService(AtomRegistry.AtomRegistry, opened.registry), Effect.orDie)
    expect(A.map(opened.asked, (entry) => entry.call)).toEqual(["SignUp"])
    expect(opened.signedIn.times).toBe(1)
  })
)

it("shows the membership waiting sentence and sign-out action", () => {
  const screen = ReactDOMServer.renderToStaticMarkup(React.createElement(WaitForOrganization, { onSignOut: vi.fn() }))
  expect(screen).toContain(">An operator or an admin adds you to an organization</h1>")
  expect(screen).toContain(">Sign out</button>")
  expect(screen).not.toContain("Create organization")
})

/**
 * What the browser's own check said of a box before the forms moved here: the validity state the HTML standard gives
 * a typed value of that box (`valueMissing` for `required`, `typeMismatch` for `type="email"`, `tooShort` for
 * `minLength`), each with the sentence the form says for it. Chrome and Firefox implement the standard's rule.
 */
type Browser = "valid" | "valueMissing" | "typeMismatch" | "tooShort"

/**
 * The email box, as the browser checked it in both forms: its value sanitized first (newlines, and spaces at either
 * end), and that sanitized value is what was sent.
 */
type EmailCase =
  | { readonly typed: string; readonly browser: "valueMissing" | "typeMismatch" }
  | { readonly typed: string; readonly browser: "valid"; readonly sent: string }

const emailCases: ReadonlyArray<EmailCase> = [
  { typed: "", browser: "valueMissing" },
  { typed: "   ", browser: "valueMissing" },
  { typed: "dana", browser: "typeMismatch" },
  { typed: "dana@", browser: "typeMismatch" },
  { typed: "@example-works.test", browser: "typeMismatch" },
  { typed: "dana @example-works.test", browser: "typeMismatch" },
  { typed: "a@b@c.test", browser: "typeMismatch" },
  { typed: "dana@-example.test", browser: "typeMismatch" },
  { typed: "dana@example..test", browser: "typeMismatch" },
  { typed: "dana@example-works.test", browser: "valid", sent: "dana@example-works.test" },
  { typed: "  dana@example-works.test ", browser: "valid", sent: "dana@example-works.test" },
  { typed: " dana@exam\r\nple-works.test ", browser: "valid", sent: "dana@example-works.test" },
  { typed: "Dana@Example-Works.TEST", browser: "valid", sent: "dana@example-works.test" },
  { typed: "dana@localhost", browser: "typeMismatch" },
  {
    typed: "dana.o'neil+stock@example-works.test",
    browser: "valid",
    sent: "dana.o'neil+stock@example-works.test"
  }
]

const emailSentence = (browser: "valueMissing" | "typeMismatch") =>
  browser === "valueMissing" ? emailMissing : emailRefused

describe("password sign-in with an email or username", () => {
  it.each(
    A.map(emailCases, (item): EmailCase =>
      item.typed === "dana" ? { typed: item.typed, browser: "valid", sent: item.typed } : item
    )
  )("sign-in email $typed is $browser", (tried) => {
    const read = signInForm.read(signInTyped({ email: tried.typed }))
    if (tried.browser === "valid") {
      assertSuccess(
        Result.map(read, ({ email, password }) => ({
          email: Redacted.value<string>(email),
          password: Redacted.value(password)
        })),
        { email: tried.sent, password: "local-test-password" }
      )
    } else {
      assertFailure(read, onBoxes({ email: tried.browser === "valueMissing" ? identifierMissing : identifierRefused }))
    }
  })

  it("accepts the five valid emails and the username", () => {
    const accepted = A.filter(emailCases, ({ typed }) =>
      Result.isSuccess(signInForm.read(signInTyped({ email: typed })))
    )
    expect(accepted).toHaveLength(6)
  })

  const signInPasswordCases: ReadonlyArray<readonly [string, Browser]> = [
    ["", "valueMissing"],
    [" ", "valid"],
    ["x", "valid"],
    ["local-test-password", "valid"]
  ]
  it.each(signInPasswordCases)("password %j is %s", (typed, browser) => {
    const read = signInForm.read(signInTyped({ password: typed }))
    if (browser === "valid") {
      assertSuccess(
        Result.map(read, ({ password }) => Redacted.value(password)),
        typed
      )
    } else {
      assertFailure(read, onBoxes({ password: passwordMissing }))
    }
  })

  it("says both boxes at once when both are refused", () => {
    assertFailure(
      signInForm.read(signInTyped({ email: "da", password: "" })),
      onBoxes({ email: identifierRefused, password: passwordMissing })
    )
  })
})

describe("parity with the browser's own check of the sign-up form", () => {
  it.each(emailCases)("sign-up email $typed is $browser", (tried) => {
    const read = signUpForm.read(signUpTyped({ email: tried.typed }))
    if (tried.browser === "valid") {
      assertSuccess(
        Result.map(read, (account) => Redacted.value(account.email)),
        tried.sent
      )
    } else {
      assertFailure(read, onBoxes({ email: emailSentence(tried.browser) }))
    }
  })

  const signUpPasswordCases: ReadonlyArray<readonly [string, Browser]> = [
    ["", "valueMissing"],
    ["a", "tooShort"],
    [Str.repeat(11)("a"), "tooShort"],
    [Str.repeat(11)("é"), "tooShort"],
    [Str.repeat(12)("a"), "valid"],
    [Str.repeat(12)(" "), "valid"],
    [Str.repeat(128)("a"), "valid"]
  ]
  it.each(signUpPasswordCases)("password %j is %s", (typed, browser) => {
    const read = signUpForm.read(signUpTyped({ password: typed }))
    if (browser === "valid") {
      assertSuccess(
        Result.map(read, (account) => Redacted.value(account.password)),
        typed
      )
    } else {
      assertFailure(read, onBoxes({ password: browser === "valueMissing" ? passwordMissing : passwordShort }))
    }
  })

  const cases: ReadonlyArray<
    | { readonly typed: string; readonly browser: "valueMissing" | "valid"; readonly refused: true }
    | { readonly typed: string; readonly browser: "valid"; readonly refused: false; readonly sent: string }
  > = [
    { typed: "", browser: "valueMissing", refused: true },
    { typed: " ", browser: "valid", refused: true },
    { typed: "   ", browser: "valid", refused: true },
    { typed: "Rosa Lindqvist", browser: "valid", refused: false, sent: "Rosa Lindqvist" },
    { typed: "  Rosa Lindqvist ", browser: "valid", refused: false, sent: "Rosa Lindqvist" }
  ]
  it.each(cases)("name or organization $typed was $browser in the browser", (tried) => {
    const name = signUpForm.read(signUpTyped({ name: tried.typed }))
    const organization = signUpForm.read(signUpTyped({ organization: tried.typed }))
    if (tried.refused) {
      assertFailure(name, onBoxes({ name: nameMissing }))
      assertFailure(organization, onBoxes({ organization: organizationMissing }))
    } else {
      assertSuccess(
        Result.map(name, (account) => account.name),
        tried.sent
      )
      assertSuccess(
        Result.map(organization, (account) => account.organization),
        tried.sent
      )
    }
  })

  it("refuses the two browser-valid examples that contain only spaces", () => {
    const refused = A.filter(
      cases,
      ({ browser, typed }) => browser === "valid" && Result.isFailure(signUpForm.read(signUpTyped({ name: typed })))
    )
    expect(refused).toHaveLength(2)
  })

  it("says every problem at once, each on its box", () => {
    assertFailure(
      signUpForm.read(signUpForm.blank({})),
      onBoxes({ name: nameMissing, email: emailMissing, password: passwordMissing, organization: organizationMissing })
    )
  })

  it("reads a good sign-up into what is sent", () => {
    assertSuccess(
      Result.map(
        signUpForm.read(signUpTyped({ email: " rosa@lindqvist-tools.test " })),
        ({ name, email, password, organization }) => ({
          name,
          email: Redacted.value(email),
          password: Redacted.value(password),
          organization
        })
      ),
      {
        name: "Rosa Lindqvist",
        email: "rosa@lindqvist-tools.test",
        password: "a long new password",
        organization: "Lindqvist Tools"
      }
    )
  })
})

/** What the stand-in for {@link BetterAuthClient} was asked, in order. */
const Asked = S.Union([
  S.Struct({ call: S.tag("SignIn"), sent: Credentials }),
  S.Struct({ call: S.tag("SignUp"), sent: NewAccount }),
  S.Struct({ call: S.tag("CreateOrganization"), sent: NewOrganization })
]).pipe(S.toTaggedUnion("call"), $I.annotate("Asked", { description: "A recorded call to Better Auth." }))
type Asked = typeof Asked.Type

/** Calls to the {@link BetterAuthClient} stand-in succeed unless given a refusal or defect. */
interface Answers {
  readonly signIn: Effect.Effect<SignInOutcome, BetterAuthRefused>
  readonly signUp: Effect.Effect<void, BetterAuthRefused>
  readonly createOrganization: Effect.Effect<void, BetterAuthRefused>
}

/** A {@link BetterAuthRefused} as Better Auth's client gives one, with a code when it has one. */
const refusal = (refused: Parameters<typeof BetterAuthRefused.make>[0]) => Effect.fail(BetterAuthRefused.make(refused))

type Forms = ReturnType<typeof makeSignInForms>

const makeFormApis = (forms: Forms) => (registry: AtomRegistry.AtomRegistry) => {
  const signIn = new FormApi({
    ...forms.signInForm.options({}),
    ...forms.signInForm.saving((submission) => registry.set(forms.signInForm.submitOf(signIn), submission))
  })
  const signUp = new FormApi({
    ...forms.signUpForm.options({}),
    ...forms.signUpForm.saving((submission) => registry.set(forms.signUpForm.submitOf(signUp), submission))
  })
  return { signIn, signUp }
}

interface Page extends ReturnType<ReturnType<typeof makeFormApis>> {
  readonly forms: Forms
  readonly registry: AtomRegistry.AtomRegistry
  readonly asked: ReadonlyArray<Asked>
  readonly signedIn: { readonly times: number }
  readonly secondFactor: ReadonlyArray<ReadonlyArray<SecondFactorMethod>>
  readonly focused: ReadonlyArray<string>
}

/** The two forms {@link makeSignInForms} builds on a Better Auth stand-in, with their controls and submits
 * mounted in the test scope. */
const page = Effect.fn("SignInTest.page")(function* (
  answers: Partial<Answers>
): Effect.fn.Return<Page, never, Scope.Scope> {
  const asked: Array<Asked> = []
  const answering: Answers = {
    signIn: Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    signUp: Effect.void,
    createOrganization: Effect.void,
    ...answers
  }
  const auth: BetterAuthClient<never> = {
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    verifySecondFactor: () => Effect.void,
    requestCode: () => Effect.void,
    redeemCode: () => Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    requestVerification: () => Effect.void,
    verifyEmail: () => Effect.void,
    requestPasswordReset: () => Effect.void,
    resetPassword: () => Effect.void,
    requestEmailChange: () => Effect.void,
    changeEmail: () => Effect.void,
    preload: Effect.void,
    signIn: (sent) =>
      Effect.suspend(() => {
        asked.push(Asked.cases.SignIn.make({ sent }))
        return answering.signIn
      }),
    signUp: (sent) =>
      Effect.suspend(() => {
        asked.push(Asked.cases.SignUp.make({ sent }))
        return answering.signUp
      }),
    signOut: Effect.void,
    createOrganization: (sent) =>
      Effect.suspend(() => {
        asked.push(Asked.cases.CreateOrganization.make({ sent }))
        return answering.createOrganization
      }),
    setActiveOrganization: () => Effect.void
  }
  const signedIn = { times: 0 }
  const secondFactor: Array<ReadonlyArray<SecondFactorMethod>> = []
  const forms = makeSignInForms({
    words: English.words,
    auth,
    signedIn: Effect.sync(() => {
      signedIn.times += 1
    }),
    secondFactorAsked: (methods) =>
      Effect.sync(() => {
        secondFactor.push(methods)
      })
  })
  const registry = yield* makeRegistry()
  const { signIn, signUp } = makeFormApis(forms)(registry)
  yield* AtomRegistry.mount(registry, forms.signInForm.submitOf(signIn))
  yield* AtomRegistry.mount(registry, forms.signUpForm.submitOf(signUp))
  yield* mount(signIn.mount)
  yield* Effect.forEach(
    ["email", "password"] as const,
    (name) => mount(() => new FieldApi({ form: signIn, name }).mount()),
    { concurrency: 1 }
  )
  yield* mount(signUp.mount)
  const signUpOrder = ["name", "email", "password", "organization"] as const
  yield* Effect.forEach(signUpOrder, (name) => mount(() => new FieldApi({ form: signUp, name }).mount()), {
    concurrency: 1
  })
  // Where the page draws the sign-up form, in the order its boxes are drawn. Node has no document, so its first
  // marked box is the first of them TanStack holds a problem for, and focusing it is written down.
  const focused: Array<string> = []
  drawnIn(signUp, () =>
    O.map(
      A.findFirst(signUpOrder, (name) =>
        O.exists(O.fromUndefinedOr(signUp.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => focused.push(name) })
    )
  )
  return { forms, registry, signIn, signUp, asked, signedIn, secondFactor, focused }
})

/** Uses {@link submitForm} to press Sign in on what was typed and waits for Better Auth's answer. */
const signedInWith = Effect.fn("signedInWith")(function* ({
  opened,
  typed
}: {
  readonly opened: Page
  readonly typed: SignInForm.Encoded
}): Effect.fn.Return<Page, PressFailure> {
  opened.signIn.setFieldValue("email", typed.email)
  opened.signIn.setFieldValue("password", typed.password)
  yield* submitForm(() => opened.signIn.handleSubmit())
  // The form's own check refused the press: nothing was sent, and nothing is waited for.
  if (!AsyncResult.isInitial(opened.registry.get(opened.forms.signInForm.submitOf(opened.signIn)))) {
    yield* Effect.exit(
      AtomRegistry.getResult(opened.registry, opened.forms.signInForm.submitOf(opened.signIn), {
        suspendOnWaiting: true
      })
    )
  }
  return opened
})

/** Uses {@link submitForm} to press Create account on what was typed and waits for Better Auth's answers. */
const signedUpWith = Effect.fn("signedUpWith")(function* ({
  opened,
  typed
}: {
  readonly opened: Page
  readonly typed: SignUpForm.Encoded
}): Effect.fn.Return<Page, PressFailure> {
  opened.signUp.setFieldValue("name", typed.name)
  opened.signUp.setFieldValue("email", typed.email)
  opened.signUp.setFieldValue("password", typed.password)
  opened.signUp.setFieldValue("organization", typed.organization)
  yield* submitForm(() => opened.signUp.handleSubmit())
  // The form's own check refused the press: nothing was sent, and nothing is waited for.
  if (!AsyncResult.isInitial(opened.registry.get(opened.forms.signUpForm.submitOf(opened.signUp)))) {
    yield* Effect.exit(
      AtomRegistry.getResult(opened.registry, opened.forms.signUpForm.submitOf(opened.signUp), {
        suspendOnWaiting: true
      })
    )
  }
  return opened
})

describe("signing in, through a stand-in for Better Auth", () => {
  it.effect(
    "marks the boxes on Sign in and asks Better Auth nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signIn, asked } = yield* signedInWith({ opened: yield* page({}), typed: { email: "", password: "" } })
      expect(signIn.getFieldMeta("email")?.errors).toMatchObject([{ message: identifierMissing }])
      expect(signIn.getFieldMeta("password")?.errors).toMatchObject([{ message: passwordMissing }])
      expect(asked).toEqual([])
      // As typed after the press, the mark goes.
      signIn.setFieldValue("email", "dana@example-works.test")
      expect(signIn.getFieldMeta("email")?.errors).toEqual([])
    })
  )

  it.effect(
    "signs in with the email as the browser hands it over and the password as typed, then asks who is signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signIn, asked, signedIn } = yield* signedInWith({
        opened: yield* page({}),
        typed: {
          email: " dana@exam\r\nple-works.test ",
          password: "local-test-password"
        }
      })
      expect(
        Eq.equals(asked, [
          Asked.cases.SignIn.make({
            sent: Result.getOrThrow(
              Credentials.decodeResult({ email: "dana@example-works.test", password: "local-test-password" })
            )
          })
        ])
      ).toBe(true)
      expect(signedIn.times).toBe(1)
      expect(signIn.state.errors).toEqual([])
    })
  )

  it.effect(
    "says a wrong email or password of the form in the app's sentence, on neither box",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const wrong = yield* page({
        signIn: refusal({
          status: O.some(401),
          code: O.some("INVALID_EMAIL_OR_PASSWORD"),
          sentence: O.some("Invalid email or password")
        })
      })
      const { signIn, signedIn } = yield* signedInWith({ opened: wrong, typed: signInTyped({}) })
      expect(signIn.state.errors).toContainEqual(
        plainSentence("The email or password is wrong. Check both, then sign in again.")
      )
      expect(signIn.getFieldMeta("email")?.errors).toEqual([])
      expect(signIn.getFieldMeta("password")?.errors).toEqual([])
      expect(signedIn.times).toBe(0)
    })
  )

  it.effect(
    "says too many attempts, and a refusal that brought no answer, in the page's own words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const limited = yield* signedInWith({
        opened: yield* page({ signIn: refusal({ status: O.some(429), sentence: O.some("Too many requests") }) }),
        typed: signInTyped({})
      })
      expect(limited.signIn.state.errors).toContainEqual(
        plainSentence("Too many attempts. Wait a minute, then try again.")
      )
      const unanswered = yield* signedInWith({
        opened: yield* page({ signIn: refusal({ status: O.none(), sentence: O.none() }) }),
        typed: signInTyped({})
      })
      expect(unanswered.signIn.state.errors).toContainEqual(
        plainSentence("The server could not be reached. Check the connection and try again.")
      )
    })
  )

  it.effect(
    "signs in as a test account through the same form's submit, its refusal said under the form shown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const opened = yield* page({
        signIn: refusal({
          status: O.some(401),
          code: O.some("INVALID_EMAIL_OR_PASSWORD"),
          sentence: O.some("Invalid email or password")
        })
      })
      // The page shows the sign-up form; the test account's button is pressed.
      opened.registry.set(opened.forms.signInForm.submitOf(opened.signIn), {
        values: { email: "marcus@example-works.test", password: "local-test-password" },
        form: opened.signUp
      })
      yield* Effect.exit(
        AtomRegistry.getResult(opened.registry, opened.forms.signInForm.submitOf(opened.signIn), {
          suspendOnWaiting: true
        })
      )
      expect(
        Eq.equals(opened.asked, [
          Asked.cases.SignIn.make({
            sent: Result.getOrThrow(
              Credentials.decodeResult({ email: "marcus@example-works.test", password: "local-test-password" })
            )
          })
        ])
      ).toBe(true)
      expect(opened.signUp.state.errors).toContainEqual(
        plainSentence("The email or password is wrong. Check both, then sign in again.")
      )
      expect(opened.signIn.state.errors).toEqual([])
    })
  )
})

describe("signing up, through a stand-in for Better Auth", () => {
  it.effect(
    "marks every box on Create account, focuses the first, and asks Better Auth nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const opened = yield* signedUpWith({
        opened: yield* page({}),
        typed: signUpTyped({ name: "", email: "rosa", password: "short" })
      })
      expect(opened.signUp.getFieldMeta("name")?.errors).toMatchObject([{ message: nameMissing }])
      expect(opened.signUp.getFieldMeta("email")?.errors).toMatchObject([{ message: emailRefused }])
      expect(opened.signUp.getFieldMeta("password")?.errors).toMatchObject([{ message: passwordShort }])
      expect(opened.signUp.getFieldMeta("organization")?.errors).toEqual([])
      expect(opened.focused).toEqual(["name"])
      expect(opened.asked).toEqual([])
    })
  )

  it.effect(
    "makes the account, then its organization with a slug of its name, then asks who is signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { asked, signedIn, signUp } = yield* signedUpWith({
        opened: yield* page({}),
        typed: signUpTyped({ name: " Rosa Lindqvist ", email: " rosa@lindqvist-\r\ntools.test " })
      })
      expect(A.map(asked, (entry) => entry.call)).toEqual(["SignUp", "CreateOrganization"])
      expect(
        Eq.equals(
          A.get(asked, 0),
          O.some(
            Asked.cases.SignUp.make({
              sent: NewAccount.make({
                name: "Rosa Lindqvist",
                email: Result.getOrThrow(AccountEmail.decodeResult("rosa@lindqvist-tools.test")),
                password: Redacted.make("a long new password")
              })
            })
          )
        )
      ).toBe(true)
      const organization = A.get(asked, 1).pipe(
        O.filter(Asked.guards.CreateOrganization),
        O.map(({ sent }) => sent)
      )
      assertSome(
        O.map(organization, (sent) => sent.name),
        "Lindqvist Tools"
      )
      expect(O.exists(organization, (sent) => /^lindqvist-tools-[0-9a-f]{6}$/.test(sent.slug))).toBe(true)
      expect(signedIn.times).toBe(1)
      expect(signUp.state.errors).toEqual([])
    })
  )

  const alreadyAnAccount = "An account with this email already exists. Sign in instead, or use another email."
  const breached = "This password has appeared in a data breach. Choose another one."
  const fieldRefusals = [
    {
      field: "email" as const,
      otherField: "password" as const,
      status: 422,
      code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
      sentence: O.some("User already exists. Use another email."),
      expected: alreadyAnAccount
    },
    {
      field: "email" as const,
      otherField: "password" as const,
      status: 422,
      code: "USER_ALREADY_EXISTS",
      sentence: O.some("  "),
      expected: alreadyAnAccount
    },
    {
      field: "password" as const,
      otherField: "email" as const,
      status: 400,
      code: "PASSWORD_COMPROMISED",
      sentence: O.none(),
      expected: breached
    }
  ]

  it.effect.each(fieldRefusals)(
    "marks and focuses $field on $code, in the app's sentence for it",
    Effect.fnUntraced(function* ({
      field,
      otherField,
      status,
      code,
      sentence,
      expected
    }: (typeof fieldRefusals)[number]): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signUp, asked, signedIn, focused } = yield* signedUpWith({
        opened: yield* page({ signUp: refusal({ status: O.some(status), code: O.some(code), sentence }) }),
        typed: signUpTyped({})
      })
      expect(signUp.state.errors).toEqual([])
      expect(signUp.getFieldMeta(field)?.errors).toEqual([expected])
      expect(signUp.getFieldMeta(otherField)?.errors).toEqual([])
      expect(focused).toEqual([field])
      expect(A.map(asked, (entry) => entry.call)).toEqual(["SignUp"])
      expect(signedIn.times).toBe(0)
    })
  )

  const refusals = [
    {
      name: "no code",
      status: 422,
      code: O.none(),
      sentence: O.some("User already exists. Use another email."),
      expected: "The account was not made. Try again."
    },
    {
      name: "unrelated code",
      status: 422,
      code: O.some("INVALID_EMAIL_OR_PASSWORD"),
      sentence: O.some("Invalid email or password"),
      expected: "The email or password is wrong. Check both, then sign in again."
    },
    {
      name: "future code",
      status: 422,
      code: O.some("FUTURE_REFUSAL"),
      sentence: O.some("This password appears in known data breaches, so it is easy to guess. Choose a different one."),
      expected: "The account was not made. Try again."
    },
    {
      name: "closed sign-up",
      status: 403,
      code: O.none(),
      sentence: O.some("Sign-up is closed."),
      expected: "New accounts are not open here. Ask the person who runs this app to add your email, then try again."
    },
    {
      name: "rate-limited duplicate email",
      status: 429,
      code: O.some("USER_ALREADY_EXISTS"),
      sentence: O.some("User already exists."),
      expected: "Too many attempts. Wait a minute, then try again."
    },
    {
      name: "malformed email",
      status: 400,
      code: O.some("INVALID_EMAIL"),
      sentence: O.some("Invalid email"),
      expected: "Email was not accepted. Check it and try again."
    }
  ]

  it.effect.each(refusals)(
    "puts $name on the form, on neither box",
    Effect.fnUntraced(function* ({
      status,
      code,
      sentence,
      expected
    }: (typeof refusals)[number]): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signUp, asked, signedIn, focused } = yield* signedUpWith({
        opened: yield* page({ signUp: refusal({ status: O.some(status), code, sentence }) }),
        typed: signUpTyped({})
      })
      expect(signUp.state.errors).toContainEqual(plainSentence(expected))
      expect(signUp.getFieldMeta("email")?.errors).toEqual([])
      expect(signUp.getFieldMeta("password")?.errors).toEqual([])
      expect(focused).toEqual([])
      expect(A.map(asked, (entry) => entry.call)).toEqual(["SignUp"])
      expect(signedIn.times).toBe(0)
    })
  )

  it.effect.each([
    { organization: "North... / + Line", stem: "north-line" },
    { organization: "abcdefghijklmnopqrstuvwxyz0123456789abcdef", stem: "abcdefghijklmnopqrstuvwxyz0123456789abcd" },
    {
      organization: "abcdefghijklmnopqrstuvwxyz0123456789abc / rest",
      stem: "abcdefghijklmnopqrstuvwxyz0123456789abc-"
    },
    { organization: "東京！", stem: "organization" }
  ])(
    "makes the expected organization slug for $organization",
    Effect.fnUntraced(function* ({
      organization,
      stem
    }: {
      readonly organization: string
      readonly stem: string
    }): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { asked } = yield* signedUpWith({ opened: yield* page({}), typed: signUpTyped({ organization }) })
      const created = O.filter(A.get(asked, 1), Asked.guards.CreateOrganization)
      assertSome(
        O.map(created, ({ sent }) => sent.name),
        organization
      )
      expect(O.exists(created, ({ sent }) => new RegExp(`^${stem}-[0-9a-f]{6}$`).test(sent.slug))).toBe(true)
    })
  )

  it.effect(
    "says a refused organization of the form, the account made, and does not ask who is signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signUp, asked, signedIn } = yield* signedUpWith({
        opened: yield* page({
          createOrganization: refusal({
            status: O.some(400),
            code: O.some("ORGANIZATION_ALREADY_EXISTS"),
            sentence: O.some("Organization already exists")
          })
        }),
        typed: signUpTyped({})
      })
      expect(A.map(asked, (entry) => entry.call)).toEqual(["SignUp", "CreateOrganization"])
      expect(signUp.state.errors).toContainEqual(
        plainSentence("An organization with this name already exists. Choose another name.")
      )
      expect(signedIn.times).toBe(0)
    })
  )
})

const drawOn = (registry: AtomRegistry.AtomRegistry) => (screen: React.ReactNode) =>
  ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext.Provider, { value: registry }, screen))

const signInFeatures = (signUp: SignUpOffer) =>
  SignInFeatures.make({ signUp, pwnedPasswordCheck: false, testAccounts: O.none() })

it.effect(
  "offers one outline Discord sign-in only when enabled, alongside one filled submit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const draw = (features: O.Option<SignInFeatures>) => drawOn(registry)(React.createElement(SignIn, { features }))
    const offer = (discord: boolean) =>
      O.some(
        SignInFeatures.make({
          discord,
          signUp: SignUpOffer.Enum.Closed,
          pwnedPasswordCheck: false,
          testAccounts: O.none()
        })
      )
    expect(draw(O.none())).not.toContain("Sign in with Discord")
    expect(draw(offer(false))).not.toContain("Sign in with Discord")
    const markup = draw(offer(true))
    expect(Str.split(markup, "Sign in with Discord")).toHaveLength(2)
    expect(markup).toMatch(/<button[^>]*data-variant="outline"[^>]*>Sign in with Discord/)
    expect(Str.split(markup, 'data-variant="default"')).toHaveLength(2)
    expect(markup).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*data-variant="default")/)
  })
)

it.effect.each([
  { offer: "Unknown", features: O.none<SignInFeatures>() },
  { offer: SignUpOffer.Enum.Closed, features: O.some(signInFeatures(SignUpOffer.Enum.Closed)) },
  { offer: SignUpOffer.Enum.Invited, features: O.some(signInFeatures(SignUpOffer.Enum.Invited)) },
  { offer: SignUpOffer.Enum.Open, features: O.some(signInFeatures(SignUpOffer.Enum.Open)) }
] as const)(
  "offers account creation according to $offer features",
  Effect.fnUntraced(function* ({
    offer,
    features
  }: {
    readonly offer: SignUpOffer | "Unknown"
    readonly features: O.Option<SignInFeatures>
  }): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const button = vi.spyOn(Buttons, "Button")
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        button.mockRestore()
      })
    )
    const draw = () => drawOn(registry)(React.createElement(SignIn, { features }))

    expect(draw()).toContain(">Sign in</h1>")
    const offered = A.findFirst(button.mock.calls, ([props]) => props.children === "Create an account")
    if (offer === "Unknown" || offer === SignUpOffer.Enum.Closed) {
      assertNone(offered)
      return
    }
    assert(O.isSome(offered), "Account creation button is offered")
    const click = offered.value[0].onClick
    assertDefined(click)
    Reflect.apply(click, undefined, [])
    const account = draw()
    expect(account).toContain(">Create an account</h1>")
    if (offer === SignUpOffer.Enum.Invited) expect(account).toContain("For an email that has been invited.")
    else expect(account).not.toContain("For an email that has been invited.")
  })
)

it.effect(
  "signs in as the second test account and says its refusal on the visible sign-up form",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const button = vi.spyOn(Buttons, "Button")
    const { signInForm, signUpForm } = registry.get(readerSignInForms)
    const inForm = vi.spyOn(signInForm, "useForm")
    const upForm = vi.spyOn(signUpForm, "useForm")
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        button.mockRestore()
        inForm.mockRestore()
        upForm.mockRestore()
        providerSignIn.mockReset()
      })
    )
    providerSignIn.mockImplementation(() =>
      refusal({
        status: O.some(401),
        code: O.some("INVALID_EMAIL_OR_PASSWORD"),
        sentence: O.some("Invalid email or password")
      })
    )
    const password = "local-test-password"
    const accounts = [
      TestAccount.make({
        name: DisplayName.make("Dana"),
        email: Result.getOrThrow(AccountEmail.decodeResult("dana@example.test")),
        memberships: []
      }),
      TestAccount.make({
        name: DisplayName.make("Marcus"),
        email: Result.getOrThrow(AccountEmail.decodeResult("marcus@example.test")),
        memberships: [
          Membership.make({ organizationName: DisplayName.make("Example Works (test)"), role: "admin" }),
          Membership.make({ organizationName: DisplayName.make("North Line (test)"), role: "viewer" })
        ]
      })
    ]
    const features = SignInFeatures.make(
      Struct.assign(signInFeatures(SignUpOffer.Enum.Open), {
        testAccounts: TestAccountsOffer.makeOption({ accounts, password })
      })
    )
    const draw = () => drawOn(registry)(React.createElement(SignIn, { features: O.some(features) }))
    draw()
    const inApi = inForm.mock.results[0]?.value
    const upApi = upForm.mock.results[0]?.value
    assertDefined(inApi)
    assertDefined(upApi)
    inForm.mockReturnValue(inApi)
    upForm.mockReturnValue(upApi)
    yield* AtomRegistry.mount(registry, signInForm.submitOf(inApi))
    yield* mount(inApi.mount)
    yield* mount(upApi.mount)

    const switchButton = A.findFirst(button.mock.calls, ([props]) => props.children === "Create an account")
    assert(O.isSome(switchButton), "Account creation button is present")
    const switchForm = switchButton.value[0].onClick
    assertDefined(switchForm)
    Reflect.apply(switchForm, undefined, [])
    button.mockClear()
    const signUp = draw()
    expect(signUp).toContain(">Create an account</h1>")
    expect(signUp).toContain(" as Marcus</span>")
    // Each account says where it belongs and as what, one line an organization.
    expect(signUp).toContain(">Admin, Example Works (test)<")
    expect(signUp).toContain(">Viewer, North Line (test)<")
    const testButtons = A.filter(button.mock.calls, ([props]) => props.variant === "outline" && props.size === "touch")
    expect(testButtons).toHaveLength(2)
    const second = A.get(testButtons, 1)
    assert(O.isSome(second), "Second account button is present")
    const click = second.value[0].onClick
    assertDefined(click)
    Reflect.apply(click, undefined, [])
    yield* Effect.exit(AtomRegistry.getResult(registry, signInForm.submitOf(inApi), { suspendOnWaiting: true }))
    expect(providerSignIn.mock.calls).toEqual([
      [Result.getOrThrow(Credentials.decodeResult({ email: "marcus@example.test", password }))]
    ])
    expect(draw()).toContain("The email or password is wrong. Check both, then sign in again.")
    expect(draw()).not.toContain("Invalid email or password")
    expect(upApi.state.errors).toContainEqual(
      plainSentence("The email or password is wrong. Check both, then sign in again.")
    )
    expect(inApi.state.errors).toEqual([])
  })
)

it.effect(
  "fetches Better Auth's client once as the pointer comes, and leaves both forms clear",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const { signInForm, signUpForm } = registry.get(readerSignInForms)
    const inForm = vi.spyOn(signInForm, "useForm")
    const upForm = vi.spyOn(signUpForm, "useForm")
    const preloaded = yield* Deferred.make<void>()
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        inForm.mockRestore()
        upForm.mockRestore()
        providerPreload.mockReset()
      })
    )
    // The driver's preload never fails: a client that does not come is logged there, at Debug.
    providerPreload.mockReturnValue(Deferred.succeed(preloaded, undefined).pipe(Effect.asVoid))
    const capture = vi.fn<() => void>()
    const Screen = () => {
      // The page draws its forms in `SignInForms`, whose outer element carries the preload.
      const screen = SignInForms({ features: O.none() })
      assert(React.isValidElement<Pick<React.ComponentProps<"div">, "onPointerEnter">>(screen))
      const enter = screen.props.onPointerEnter
      assertDefined(enter)
      capture.mockImplementation(() => Reflect.apply(enter, undefined, []))
      return screen
    }
    drawOn(registry)(React.createElement(Screen))
    capture()
    yield* Deferred.await(preloaded)
    expect(providerPreload).toHaveBeenCalledOnce()
    const inApi = inForm.mock.results[0]?.value
    const upApi = upForm.mock.results[0]?.value
    assertDefined(inApi)
    assertDefined(upApi)
    expect(inApi.state.errors).toEqual([])
    expect(upApi.state.errors).toEqual([])
  })
)

it.effect(
  "carries credentials both ways, keeps account details and clears the previous refusal when switching forms",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const originalButton = Buttons.Button
    const button = vi.spyOn(Buttons, "Button")
    const { signInForm, signUpForm } = registry.get(readerSignInForms)
    const inForm = vi.spyOn(signInForm, "useForm")
    const upForm = vi.spyOn(signUpForm, "useForm")
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        button.mockRestore()
        inForm.mockRestore()
        upForm.mockRestore()
      })
    )
    const switchButton = vi.fn<() => void>()
    button.mockImplementation((props) => {
      if (props.children === "Create an account" || props.children === "I already have an account") {
        const click = props.onClick
        assertDefined(click)
        switchButton.mockImplementation(() => Reflect.apply(click, undefined, []))
      }
      return React.createElement(originalButton, props)
    })
    const features = O.some(SignInFeatures.make({ signUp: "Open", pwnedPasswordCheck: false, testAccounts: O.none() }))
    const draw = () =>
      ReactDOMServer.renderToStaticMarkup(
        React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(SignIn, { features }))
      )

    expect(draw()).toContain(">Sign in</h1>")
    const inApi = inForm.mock.results[0]?.value
    const upApi = upForm.mock.results[0]?.value
    assertDefined(inApi)
    assertDefined(upApi)
    // Server rendering exposes the button handlers. Retain the mounted form APIs between renders.
    inForm.mockReturnValue(inApi)
    upForm.mockReturnValue(upApi)
    yield* mount(inApi.mount)
    yield* mount(upApi.mount)
    // A static render mounts no box; the email box is mounted as the browser mounts it, so a refusal is put on it.
    yield* mount(() => new FieldApi({ form: upApi, name: "email" }).mount())
    const first = { email: "dana@example.test", password: "first password" }
    const second = { email: "rosa@example.test", password: "second password" }
    inApi.setFieldValue("email", first.email)
    inApi.setFieldValue("password", first.password)
    signInForm.put(inApi, "onServer", saidOfForm("Invalid email or password"))
    expect(inApi.state.errors).toContainEqual(plainSentence("Invalid email or password"))

    switchButton()
    expect(draw()).toContain(">Create an account</h1>")
    expect(upApi.state.values).toMatchObject(first)
    expect(inApi.state.errors).toEqual([])
    const details = { name: "Rosa", organization: "Prairie Tools" }
    upApi.setFieldValue("name", details.name)
    upApi.setFieldValue("organization", details.organization)
    upApi.setFieldValue("email", second.email)
    upApi.setFieldValue("password", second.password)
    signUpForm.put(upApi, "onServer", Problems.make({ fields: { email: "User already exists. Use another email." } }))
    expect(upApi.getFieldMeta("email")?.errors).toEqual(["User already exists. Use another email."])

    switchButton()
    expect(upApi.getFieldMeta("email")?.errors).toEqual([])
    expect(draw()).toContain(">Sign in</h1>")
    expect(inApi.state.values).toMatchObject(second)
    expect(inApi.state.errors).toEqual([])
    switchButton()
    expect(draw()).toContain(">Create an account</h1>")
    expect(upApi.state.values).toEqual({ ...second, ...details })
  })
)

it("redacts passwords in both decoded forms", () => {
  const password = "keep this password private"
  const signIn = signInForm.read(signInTyped({ password }))
  const signUp = signUpForm.read(signUpTyped({ password }))
  assertSuccess(
    Result.map(signIn, (fields) => Redacted.isRedacted(fields.password)),
    true
  )
  assertSuccess(
    Result.map(signUp, (fields) => Redacted.isRedacted(fields.password)),
    true
  )
  assertSuccess(
    Result.map(signIn, (fields) => Redacted.value(fields.password)),
    password
  )
  assertSuccess(
    Result.map(signUp, (fields) => Redacted.value(fields.password)),
    password
  )
  expect(Formatter.format(signIn)).not.toContain(password)
  expect(Formatter.format(signUp)).not.toContain(password)
})

describe("what is said of a failure that is no refusal", () => {
  it("says a defect as every screen does, and an interrupt as nothing", () => {
    expect(signInForm.refusal(Cause.die("boom"))).toEqual(
      saidOfForm("It may not have gone through. Reload the page to see what is stored before trying again.")
    )
    expect(signUpForm.refusal(Cause.interrupt())).toEqual(noProblems)
  })
})

it("generates organization names that decode to valid slug stems", () => {
  new TestSchema.Asserts(organizationSlugCodecs.stem).arbitrary().verifyGeneration()
})

const fixedRandom = Layer.succeed(
  SecureRandom.SecureRandom,
  SecureRandom.make(() => Uint8Array.of(0xab, 0xcd, 0xef, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
)

layer(fixedRandom)("organization slug entropy", (it) => {
  it.effect(
    "makes the slug suffix from injected entropy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SecureRandom.SecureRandom> {
      const slug = yield* slugFor("North... Line")
      expect(slug).toBe("north-line-abcdef")
    })
  )
})

it.effect.each(["success", "refusal"])(
  "creating a first organization waits for Better Auth: %s",
  Effect.fnUntraced(function* (outcome: string): Effect.fn.Return<void, never, Scope.Scope> {
    const spans: Array<string> = []
    const previous = pageRuntime()
    const runtime = ManagedRuntime.make(
      Layer.succeed(
        Tracer.Tracer,
        Tracer.make({
          span: (options) => {
            spans.push(options.name)
            return Tracer.nativeTracer.span(options)
          }
        })
      )
    )
    installPageRuntime(runtime)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
    )
    const arrived = yield* Deferred.make<NewOrganization>()
    const answer = yield* Deferred.make<void, BetterAuthRefused>()
    providerCreate
      .mockReset()
      .mockImplementation((sent) => Deferred.succeed(arrived, sent).pipe(Effect.andThen(Deferred.await(answer))))
    const registry = yield* makeRegistry()
    yield* AtomRegistry.mount(registry, createOrganization)
    const onCreated = vi.fn()
    const onSignOut = vi.fn()
    const name = "North Line"
    const card = vi.spyOn(Cards, "CardContent")
    const input = vi.spyOn(Inputs, "Input")
    const button = vi.spyOn(Buttons, "Button")
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        card.mockRestore()
        input.mockRestore()
        button.mockRestore()
      })
    )
    const draw = () => {
      button.mockClear()
      return drawOn(registry)(React.createElement(CreateOrganization, { onCreated, onSignOut }))
    }
    draw()
    const change = input.mock.lastCall?.[0].onChange
    assertDefined(change)
    Reflect.apply(change, undefined, [{ target: { value: name } }])
    draw()
    const form = card.mock.lastCall?.[0].children
    assert(React.isValidElement<React.ComponentProps<"form">>(form))
    expect(form.type).toBe("form")
    const submit = form.props.onSubmit
    assertDefined(submit)
    Reflect.apply(submit, undefined, [{ preventDefault: vi.fn() }])
    const sent = yield* Deferred.await(arrived)
    const waiting = draw()
    const pendingButton = A.findFirst(button.mock.calls, ([props]) => props.type === "submit")
    assert(O.isSome(pendingButton), "Pending submit button is present")
    expect(pendingButton.value[0].disabled).toBe(true)
    expect(waiting).toContain('aria-label="Loading"')
    expect(sent.slug).toMatch(/^north-line-[0-9a-f]{6}$/)
    expect(providerCreate.mock.calls).toEqual([[NewOrganization.make({ name, slug: sent.slug })]])
    expect(onCreated).not.toHaveBeenCalled()

    const refused = BetterAuthRefused.make({ status: O.some(403), sentence: O.some("Organization refused") })
    if (outcome === "success") yield* Deferred.succeed(answer, undefined)
    else yield* Deferred.fail(answer, refused)
    const result = yield* AtomRegistry.getResult(registry, createOrganization, { suspendOnWaiting: true }).pipe(
      Effect.result
    )
    if (outcome === "success") assertSuccess(result, undefined)
    else {
      assertFailure(result, SignInRefused.make({ reason: "The organization was not made. Try again." }))
      const settled = draw()
      const enabledButton = A.findFirst(button.mock.calls, ([props]) => props.type === "submit")
      assert(O.isSome(enabledButton), "Settled submit button is present")
      expect(enabledButton.value[0].disabled).toBe(false)
      expect(settled).toContain("The organization was not made. Try again.")
      expect(settled).not.toContain("Organization refused")
      expect(settled).not.toContain('aria-label="Loading"')
    }
    expect(onCreated).toHaveBeenCalledTimes(outcome === "success" ? 1 : 0)
    expect(A.filter(spans, (name) => name === "SignIn.createOrganization")).toHaveLength(1)
    // Sign out, beside the button, signs out and creates nothing.
    draw()
    const signOutButton = A.findFirst(button.mock.calls, ([props]) => props.children === "Sign out")
    assert(O.isSome(signOutButton), "Sign out is offered")
    const signOut = signOutButton.value[0].onClick
    assertDefined(signOut)
    Reflect.apply(signOut, undefined, [])
    expect(onSignOut).toHaveBeenCalledTimes(1)
    expect(onCreated).toHaveBeenCalledTimes(outcome === "success" ? 1 : 0)
  })
)

it.effect(
  "records the sign-up span and sends only tagged form-press messages to console and OTLP",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
    const spans: Array<string> = []
    const exported: Array<string> = []
    const console = yield* Console.Console
    const network = HttpClient.make((request) =>
      Effect.sync(() => {
        if (request.body instanceof HttpBody.Uint8Array) {
          exported.push(new TextDecoder().decode(request.body.body))
        }
        return HttpClientResponse.fromWeb(request, new Response(null, { status: 200 }))
      })
    )
    const previous = pageRuntime()
    const logging = Logger.layer([
      Logger.withConsoleError(Logger.formatLogFmt),
      OtlpLogger.make({
        url: "http://localhost/v1/logs",
        exportInterval: "1 hour",
        resource: { serviceName: "access-web-test" }
      })
    ]).pipe(
      Layer.provideMerge(OtlpExporter.layerFlusher),
      Layer.provide(OtlpSerialization.layerJson),
      Layer.provide(Layer.succeed(HttpClient.HttpClient, network))
    )
    const runtime = ManagedRuntime.make(
      Layer.mergeAll(
        Layer.succeed(
          Tracer.Tracer,
          Tracer.make({
            span: (options) => {
              spans.push(options.name)
              return Tracer.nativeTracer.span(options)
            }
          })
        ),
        Layer.succeed(Console.Console, console),
        logging
      )
    )
    installPageRuntime(runtime)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
    )
    const services = yield* runtime.contextEffect
    const opened = yield* page({})
    yield* signedUpWith({ opened, typed: signUpTyped({}) })
    expect(spans).toContain("SignIn.signUp")
    expect(opened.signedIn.times).toBe(1)
    const sentinel = "private-form-rejection"
    const message = "The sign-in form stopped before it was sent"
    const report = reportFormPress(message)
    for (const cause of [sentinel, { message: sentinel }]) {
      const rejected = vi.fn<Parameters<typeof submitForm>[0]>().mockRejectedValue(cause)
      const result = yield* Effect.result(submitForm(rejected))
      assertFailure(
        Result.mapError(result, (failure) => failure.cause),
        cause
      )
      yield* report(rejected).pipe(withPageContext)
    }
    const lines = yield* TestConsole.errorLines
    expect(lines).toHaveLength(2)
    for (const line of lines) {
      expect(line).toContain(message)
      expect(line).toContain("error.type=FormPressFailed")
      expect(line).not.toContain(sentinel)
    }
    yield* Context.get(services, OtlpExporter.Flusher).flush
    expect(exported).toHaveLength(1)
    const payload = A.join(exported, "")
    expect(payload).not.toContain(sentinel)
    expect(Str.split(payload, message)).toHaveLength(3)
    expect(Str.split(payload, "FormPressFailed")).toHaveLength(3)
  })
)

describe("a sign-up refusal code", () => {
  it.effect(
    "names the email for a duplicate account and the password for a breached one, and no box for any other code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(RefusedBox)
      yield* asserts.decoding().succeedEffect("USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "email")
      yield* asserts.decoding().succeedEffect("USER_ALREADY_EXISTS", "email")
      yield* asserts.decoding().succeedEffect("PASSWORD_COMPROMISED", "password")
      yield* asserts.decoding().failEffect("INVALID_EMAIL_OR_PASSWORD", "Expected @inventory/access-web/RefusedBox")
    })
  )
})

describe("the first organization's name, read as sign-up reads it", () => {
  it.effect(
    "refuses a name of spaces only with the organization box's sentence, and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      providerCreate.mockReset().mockImplementation(() => Effect.void)
      const registry = yield* makeRegistry()
      yield* AtomRegistry.mount(registry, createOrganization)
      const onCreated = vi.fn()
      registry.set(createOrganization, { name: "   ", onCreated })
      const result = yield* AtomRegistry.getResult(registry, createOrganization, { suspendOnWaiting: true }).pipe(
        Effect.result
      )
      assertFailure(result, OrganizationNameRefused.make({ message: "Give the organization a name." }))
      assertSome(
        registry.get(createOrganization).pipe(
          refusalOf,
          O.map((said) => said.sentence)
        ),
        "Give the organization a name."
      )
      expect(providerCreate).not.toHaveBeenCalled()
      expect(onCreated).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "sends the name without the spaces at either end",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      OrganizationNameRefused | SignInRefused | ChunkNotLoaded,
      Scope.Scope
    > {
      providerCreate.mockReset().mockImplementation(() => Effect.void)
      const registry = yield* makeRegistry()
      yield* AtomRegistry.mount(registry, createOrganization)
      const onCreated = vi.fn()
      registry.set(createOrganization, { name: "  North Line  ", onCreated })
      yield* AtomRegistry.getResult(registry, createOrganization, { suspendOnWaiting: true })
      const sent = O.flatMap(A.head(providerCreate.mock.calls), A.head)
      assertSome(
        O.map(sent, (organization) => organization.name),
        "North Line"
      )
      expect(onCreated).toHaveBeenCalledTimes(1)
    })
  )
})
