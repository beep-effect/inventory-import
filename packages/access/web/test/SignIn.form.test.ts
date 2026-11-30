/**
 * The sign-in page's two forms on Node: their blanks, their parity with the browser's own check of each box (the rule
 * the page ran before, `required`, `type="email"` and a new password's `minLength`, which the forms' codecs replace),
 * and Better Auth's refusals through a stand-in client, including the box marked and focused for a sign-up refusal.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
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
import { BetterAuthRefused, Credentials, NewAccount, NewOrganization } from "@beep/better-auth/ClientSchema"

import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { SignIn } from "@inventory/access-web/SignIn"
import {
  SignInForm,
  SignUpForm,
  emailMissing,
  emailRefused,
  makeSignInForms,
  nameMissing,
  organizationMissing,
  passwordMissing,
  passwordShort,
  signInForm,
  signUpForm
} from "@inventory/access-web/SignInForm"
import { installPageRuntime, pageRuntime } from "@inventory/client/PageRuntime"
import { Problems, noProblems, plainSentence, saidOfForm } from "@inventory/form/Form"
import { drawnIn } from "@inventory/form/FormHook"
import * as Buttons from "@inventory/ui/components/button"

import { createOrganization } from "../src/internal/firstOrganization.ts"
/** Problems said on boxes, none of the form. */
import { reportFormPress, submitForm } from "../src/internal/forms.ts"
import { $AccessWebId } from "../src/internal/identity.ts"
import { organizationSlugCodecs, slugFor } from "../src/internal/organizationSlug.ts"
import { withPageContext } from "../src/internal/pageContext.ts"
import { makeRegistry, mount } from "./Fixtures.ts"

const $I = $AccessWebId.create("SignInTest")

const providerCreate = vi.hoisted(() => vi.fn<BetterAuthClient["createOrganization"]>())
vi.mock("@beep/better-auth/Client", () => ({
  betterAuthClient: {
    preload: Effect.void,
    signIn: () => Effect.void,
    signUp: () => Effect.void,
    signOut: Effect.void,
    setActiveOrganization: () => Effect.void,
    createOrganization: providerCreate
  } satisfies BetterAuthClient
}))

type PressFailure = Effect.Error<ReturnType<typeof submitForm>>

const onBoxes = (fields: Readonly<Record<string, string>>): Problems => Problems.make({ fields })

/** A sign-in form's boxes, each good unless given. */
const signInTyped = (values: Partial<SignInForm.Encoded>): SignInForm.Encoded =>
  signInForm.blank({ email: "dana@example-works.test", password: "local-test-password", ...values })

/** A sign-up form's boxes, each good unless given. */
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
  { typed: "Dana@Example-Works.TEST", browser: "valid", sent: "Dana@Example-Works.TEST" },
  { typed: "dana@localhost", browser: "valid", sent: "dana@localhost" },
  {
    typed: "dana.o'neil+stock@example-works.test",
    browser: "valid",
    sent: "dana.o'neil+stock@example-works.test"
  }
]

const emailSentence = (browser: "valueMissing" | "typeMismatch") =>
  browser === "valueMissing" ? emailMissing : emailRefused

describe("parity with the browser's own check of the sign-in form", () => {
  it.each(emailCases)("sign-in email $typed is $browser", (tried) => {
    const read = signInForm.read(signInTyped({ email: tried.typed }))
    if (tried.browser === "valid") {
      assertSuccess(
        Result.map(read, ({ email, password }) => ({ email, password: Redacted.value(password) })),
        { email: tried.sent, password: "local-test-password" }
      )
    } else {
      assertFailure(read, onBoxes({ email: emailSentence(tried.browser) }))
    }
  })

  it("accepts the six browser-valid email examples", () => {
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
      signInForm.read(signInTyped({ email: "dana", password: "" })),
      onBoxes({ email: emailRefused, password: passwordMissing })
    )
  })
})

describe("parity with the browser's own check of the sign-up form", () => {
  it.each(emailCases)("sign-up email $typed is $browser", (tried) => {
    const read = signUpForm.read(signUpTyped({ email: tried.typed }))
    if (tried.browser === "valid") {
      assertSuccess(
        Result.map(read, (account) => account.email),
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
          email,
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

/** What the stand-in for Better Auth's client was asked, in order. */
const Asked = S.Union([
  S.Struct({ call: S.tag("signIn"), sent: Credentials }),
  S.Struct({ call: S.tag("signUp"), sent: NewAccount }),
  S.Struct({ call: S.tag("createOrganization"), sent: NewOrganization })
]).pipe(S.toTaggedUnion("call"), $I.annoteSchema("Asked", { description: "A recorded call to Better Auth." }))
type Asked = typeof Asked.Type

/** How each call of the stand-in answers: done, unless given a refusal (or a defect). */
interface Answers {
  readonly signIn: Effect.Effect<void, BetterAuthRefused>
  readonly signUp: Effect.Effect<void, BetterAuthRefused>
  readonly createOrganization: Effect.Effect<void, BetterAuthRefused>
}

/** A refusal as Better Auth's client gives one, with a code when it has one. */
const refusal = (refused: Parameters<typeof BetterAuthRefused.make>[0]) => Effect.fail(BetterAuthRefused.make(refused))

type Forms = ReturnType<typeof makeSignInForms>

const makeFormApis = (forms: Forms) => (registry: AtomRegistry.AtomRegistry) => ({
  signIn: new FormApi({
    ...forms.signInForm.options({}),
    ...forms.signInForm.saving((submission) => registry.set(forms.signInForm.submit, submission))
  }),
  signUp: new FormApi({
    ...forms.signUpForm.options({}),
    ...forms.signUpForm.saving((submission) => registry.set(forms.signUpForm.submit, submission))
  })
})

interface Page extends ReturnType<ReturnType<typeof makeFormApis>> {
  readonly forms: Forms
  readonly registry: AtomRegistry.AtomRegistry
  readonly asked: ReadonlyArray<Asked>
  readonly signedIn: { readonly times: number }
  readonly focused: ReadonlyArray<string>
}

/** The two forms on a Better Auth stand-in, with their controls and submits mounted in the test scope. */
const page = Effect.fn("SignInTest.page")(function* (
  answers: Partial<Answers>
): Effect.fn.Return<Page, never, Scope.Scope> {
  const asked: Array<Asked> = []
  const answering: Answers = {
    signIn: Effect.void,
    signUp: Effect.void,
    createOrganization: Effect.void,
    ...answers
  }
  const auth: BetterAuthClient = {
    preload: Effect.void,
    signIn: (sent) =>
      Effect.suspend(() => {
        asked.push(Asked.cases.signIn.make({ sent }))
        return answering.signIn
      }),
    signUp: (sent) =>
      Effect.suspend(() => {
        asked.push(Asked.cases.signUp.make({ sent }))
        return answering.signUp
      }),
    signOut: Effect.void,
    createOrganization: (sent) =>
      Effect.suspend(() => {
        asked.push(Asked.cases.createOrganization.make({ sent }))
        return answering.createOrganization
      }),
    setActiveOrganization: () => Effect.void
  }
  const signedIn = { times: 0 }
  const forms = makeSignInForms({
    auth,
    signedIn: Effect.sync(() => {
      signedIn.times += 1
    })
  })
  const registry = yield* makeRegistry()
  yield* AtomRegistry.mount(registry, forms.signInForm.submit)
  yield* AtomRegistry.mount(registry, forms.signUpForm.submit)
  const { signIn, signUp } = makeFormApis(forms)(registry)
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
  return { forms, registry, signIn, signUp, asked, signedIn, focused }
})

/** Presses Sign in on what was typed, and waits for Better Auth's answer. */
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
  if (!AsyncResult.isInitial(opened.registry.get(opened.forms.signInForm.submit))) {
    yield* Effect.exit(
      AtomRegistry.getResult(opened.registry, opened.forms.signInForm.submit, { suspendOnWaiting: true })
    )
  }
  return opened
})

/** Presses Create account on what was typed, and waits for Better Auth's answers. */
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
  if (!AsyncResult.isInitial(opened.registry.get(opened.forms.signUpForm.submit))) {
    yield* Effect.exit(
      AtomRegistry.getResult(opened.registry, opened.forms.signUpForm.submit, { suspendOnWaiting: true })
    )
  }
  return opened
})

describe("signing in, through a stand-in for Better Auth", () => {
  it.effect(
    "marks the boxes on Sign in and asks Better Auth nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signIn, asked } = yield* signedInWith({ opened: yield* page({}), typed: { email: "", password: "" } })
      expect(signIn.getFieldMeta("email")?.errors).toMatchObject([{ message: emailMissing }])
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
      expect(asked).toEqual([
        Asked.cases.signIn.make({
          sent: Credentials.make({ email: "dana@example-works.test", password: "local-test-password" })
        })
      ])
      expect(signedIn.times).toBe(1)
      expect(signIn.state.errors).toEqual([])
    })
  )

  it.effect(
    "says a wrong email or password of the form in Better Auth's sentence, on neither box",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const wrong = yield* page({
        signIn: refusal({
          status: O.some(401),
          code: O.some("INVALID_EMAIL_OR_PASSWORD"),
          sentence: O.some("Invalid email or password")
        })
      })
      const { signIn, signedIn } = yield* signedInWith({ opened: wrong, typed: signInTyped({}) })
      expect(signIn.state.errors).toContainEqual(plainSentence("Invalid email or password"))
      expect(signIn.getFieldMeta("email")?.errors).toEqual([])
      expect(signIn.getFieldMeta("password")?.errors).toEqual([])
      expect(signedIn.times).toBe(0)
    })
  )

  it.effect(
    "says too many attempts, and a refusal with no sentence worth reading, in the page's own words",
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
      expect(unanswered.signIn.state.errors).toContainEqual(plainSentence("Something went wrong. Try again."))
    })
  )

  it.effect(
    "signs in as a test account through the same form's submit, its refusal said under the form shown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const opened = yield* page({
        signIn: refusal({ status: O.some(401), sentence: O.some("Invalid email or password") })
      })
      // The page shows the sign-up form; the test account's button is pressed.
      opened.registry.set(opened.forms.signInForm.submit, {
        values: { email: "marcus@example-works.test", password: "local-test-password" },
        form: opened.signUp
      })
      yield* Effect.exit(
        AtomRegistry.getResult(opened.registry, opened.forms.signInForm.submit, { suspendOnWaiting: true })
      )
      expect(opened.asked).toEqual([
        Asked.cases.signIn.make({
          sent: Credentials.make({ email: "marcus@example-works.test", password: "local-test-password" })
        })
      ])
      expect(opened.signUp.state.errors).toContainEqual(plainSentence("Invalid email or password"))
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
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp", "createOrganization"])
      assertSome(
        A.get(asked, 0),
        Asked.cases.signUp.make({
          sent: NewAccount.make({
            name: "Rosa Lindqvist",
            email: "rosa@lindqvist-tools.test",
            password: "a long new password"
          })
        })
      )
      const organization = O.map(O.filter(A.get(asked, 1), Asked.guards.createOrganization), ({ sent }) => sent)
      assertSome(
        O.map(organization, (sent) => sent.name),
        "Lindqvist Tools"
      )
      expect(O.exists(organization, (sent) => /^lindqvist-tools-[0-9a-f]{6}$/.test(sent.slug))).toBe(true)
      expect(signedIn.times).toBe(1)
      expect(signUp.state.errors).toEqual([])
    })
  )

  const fieldRefusals = [
    {
      field: "email" as const,
      otherField: "password" as const,
      status: 422,
      code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
      sentence: "User already exists. Use another email."
    },
    {
      field: "email" as const,
      otherField: "password" as const,
      status: 422,
      code: "USER_ALREADY_EXISTS",
      sentence: "  User already exists.  "
    },
    {
      field: "password" as const,
      otherField: "email" as const,
      status: 400,
      code: "PASSWORD_COMPROMISED",
      sentence: "This password appears in known data breaches, so it is easy to guess. Choose a different one."
    }
  ]

  it.effect.each(fieldRefusals)(
    "marks and focuses $field on $code, in Better Auth's own sentence",
    Effect.fnUntraced(function* ({
      field,
      otherField,
      status,
      code,
      sentence
    }: (typeof fieldRefusals)[number]): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { signUp, asked, signedIn, focused } = yield* signedUpWith({
        opened: yield* page({
          signUp: refusal({ status: O.some(status), code: O.some(code), sentence: O.some(sentence) })
        }),
        typed: signUpTyped({})
      })
      expect(signUp.state.errors).toEqual([])
      expect(signUp.getFieldMeta(field)?.errors).toEqual([sentence])
      expect(signUp.getFieldMeta(otherField)?.errors).toEqual([])
      expect(focused).toEqual([field])
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp"])
      expect(signedIn.times).toBe(0)
    })
  )

  const refusals = [
    {
      name: "no code",
      status: 422,
      code: O.none(),
      sentence: O.some("User already exists. Use another email."),
      expected: "User already exists. Use another email."
    },
    {
      name: "unrelated code",
      status: 422,
      code: O.some("INVALID_EMAIL_OR_PASSWORD"),
      sentence: O.some("Invalid email or password"),
      expected: "Invalid email or password"
    },
    {
      name: "future code",
      status: 422,
      code: O.some("FUTURE_REFUSAL"),
      sentence: O.some("This password appears in known data breaches, so it is easy to guess. Choose a different one."),
      expected: "This password appears in known data breaches, so it is easy to guess. Choose a different one."
    },
    {
      name: "closed sign-up",
      status: 422,
      code: O.none(),
      sentence: O.some(
        "New accounts are not open here. Ask the person who runs this app to add your email, then try again."
      ),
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
      name: "duplicate email with a whitespace-only sentence",
      status: 422,
      code: O.some("USER_ALREADY_EXISTS"),
      sentence: O.some("  "),
      expected: "Try again, and reload the page if it keeps happening."
    },
    {
      name: "compromised password without a sentence",
      status: 400,
      code: O.some("PASSWORD_COMPROMISED"),
      sentence: O.none(),
      expected: "Something went wrong. Try again."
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
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp"])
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
      const created = O.filter(A.get(asked, 1), Asked.guards.createOrganization)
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
          createOrganization: refusal({ status: O.some(400), sentence: O.some("Organization already exists") })
        }),
        typed: signUpTyped({})
      })
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp", "createOrganization"])
      expect(signUp.state.errors).toContainEqual(plainSentence("Organization already exists"))
      expect(signedIn.times).toBe(0)
    })
  )
})

it.effect(
  "carries credentials both ways, keeps account details and clears the previous refusal when switching forms",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const originalButton = Buttons.Button
    const button = vi.spyOn(Buttons, "Button")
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
    const features = O.some(SignInFeatures.make({ signUp: "open", pwnedPasswordCheck: false, testAccounts: O.none() }))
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
    const first = { email: "dana@example.test", password: "first password" }
    const second = { email: "rosa@example.test", password: "second password" }
    inApi.setFieldValue("email", first.email)
    inApi.setFieldValue("password", first.password)
    signInForm.put(inApi, "onSubmit", saidOfForm("Invalid email or password"))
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

    switchButton()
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
    const name = "North Line"
    registry.set(createOrganization, { name, onCreated })
    const sent = yield* Deferred.await(arrived)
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
    else assertFailure(result, refused)
    expect(onCreated).toHaveBeenCalledTimes(outcome === "success" ? 1 : 0)
    expect(A.filter(spans, (name) => name === "SignIn.createOrganization")).toHaveLength(1)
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
