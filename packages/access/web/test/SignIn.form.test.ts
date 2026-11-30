/**
 * The sign-in page's two forms on Node: their blanks, their parity with the browser's own check of each box (the rule
 * the page ran before, `required`, `type="email"` and a new password's `minLength`, which the forms' codecs replace),
 * and Better Auth's refusals through a stand-in client, including the box marked and focused for a sign-up refusal.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import { BetterAuthRefused, Credentials, NewAccount, NewOrganization } from "@beep/better-auth/ClientSchema"

import type { SignInForm } from "@inventory/access-web/SignInForm"
import {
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
import { FormSentence, Problems, noProblems, saidOfForm } from "@inventory/form/Form"
import { drawnIn } from "@inventory/form/FormHook"

/** Problems said on boxes, none of the form. */
const onBoxes = (fields: Readonly<Record<string, string>>): Problems => Problems.make({ form: O.none(), fields })

// `sayError` writes each failure to the console for whoever is debugging; the tests read only its words.
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => undefined)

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
  it("refuses the emails the browser refused, in the box's sentence, and sends what it sent", () => {
    for (const tried of emailCases) {
      const read = signInForm.read(signInTyped({ email: tried.typed }))
      if (tried.browser === "valid") {
        assertSuccess(read, Credentials.make({ email: tried.sent, password: "local-test-password" }))
      } else {
        assertFailure(read, onBoxes({ email: emailSentence(tried.browser) }))
      }
    }
    expect(A.filter(emailCases, (tried) => tried.browser === "valid").length).toBe(5)
  })

  it("refuses only an empty password, and sends any other as typed", () => {
    const cases: ReadonlyArray<readonly [string, Browser]> = [
      ["", "valueMissing"],
      [" ", "valid"],
      ["x", "valid"],
      ["local-test-password", "valid"]
    ]
    for (const [typed, browser] of cases) {
      const read = signInForm.read(signInTyped({ password: typed }))
      if (browser === "valid") {
        assertSuccess(read, Credentials.make({ email: "dana@example-works.test", password: typed }))
      } else {
        assertFailure(read, onBoxes({ password: passwordMissing }))
      }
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
  it("refuses the emails the browser refused, as the sign-in form does", () => {
    for (const tried of emailCases) {
      const read = signUpForm.read(signUpTyped({ email: tried.typed }))
      if (tried.browser === "valid") {
        expect(Result.map(read, (account) => account.email)).toEqual(Result.succeed(tried.sent))
      } else {
        assertFailure(read, onBoxes({ email: emailSentence(tried.browser) }))
      }
    }
  })

  it("refuses an empty new password and one shorter than 12 characters, counted as the browser counts them", () => {
    const cases: ReadonlyArray<readonly [string, Browser]> = [
      ["", "valueMissing"],
      ["a", "tooShort"],
      [Str.repeat(11)("a"), "tooShort"],
      [Str.repeat(11)("é"), "tooShort"],
      [Str.repeat(12)("a"), "valid"],
      [Str.repeat(12)(" "), "valid"],
      [Str.repeat(128)("a"), "valid"]
    ]
    for (const [typed, browser] of cases) {
      const read = signUpForm.read(signUpTyped({ password: typed }))
      if (browser === "valid") {
        expect(Result.map(read, (account) => account.password)).toEqual(Result.succeed(typed))
      } else {
        assertFailure(read, onBoxes({ password: browser === "valueMissing" ? passwordMissing : passwordShort }))
      }
    }
  })

  it("refuses an empty name or organization, as `required` did, and one of spaces only, as Benjamin chose", () => {
    // `browser` is the browser's own verdict. A box of spaces only passed it; it is refused now, the one difference
    // from the browser's check (decisions/2026-11-29-a-name-of-spaces-only-at-sign-up.md), and a name is sent without
    // the spaces around it.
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
    for (const tried of cases) {
      const name = signUpForm.read(signUpTyped({ name: tried.typed }))
      const organization = signUpForm.read(signUpTyped({ organization: tried.typed }))
      if (tried.refused) {
        assertFailure(name, onBoxes({ name: nameMissing }))
        assertFailure(organization, onBoxes({ organization: organizationMissing }))
      } else {
        expect(Result.map(name, (account) => account.name)).toEqual(Result.succeed(tried.sent))
        expect(Result.map(organization, (account) => account.organization)).toEqual(Result.succeed(tried.sent))
      }
    }
    // The decided difference: what the browser let through and the form refuses.
    expect(A.filter(cases, (tried) => tried.browser === "valid" && tried.refused).length).toBe(2)
  })

  it("says every problem at once, each on its box", () => {
    assertFailure(
      signUpForm.read(signUpForm.blank({})),
      onBoxes({ name: nameMissing, email: emailMissing, password: passwordMissing, organization: organizationMissing })
    )
  })

  it("reads a good sign-up into what is sent", () => {
    assertSuccess(
      signUpForm.read(signUpTyped({ email: " rosa@lindqvist-tools.test " })),
      SignUpForm.make({
        name: "Rosa Lindqvist",
        email: "rosa@lindqvist-tools.test",
        password: "a long new password",
        organization: "Lindqvist Tools"
      })
    )
  })
})

/** What the stand-in for Better Auth's client was asked, in order. */
type Asked =
  | { readonly call: "signIn"; readonly sent: Credentials }
  | { readonly call: "signUp"; readonly sent: NewAccount }
  | { readonly call: "createOrganization"; readonly sent: NewOrganization }

/** How each call of the stand-in answers: done, unless given a refusal (or a defect). */
interface Answers {
  readonly signIn: Effect.Effect<void, BetterAuthRefused>
  readonly signUp: Effect.Effect<void, BetterAuthRefused>
  readonly createOrganization: Effect.Effect<void, BetterAuthRefused>
}

/** A refusal as Better Auth's client gives one, with a code when it has one. */
const refusal = (refused: Parameters<typeof BetterAuthRefused.make>[0]) => Effect.fail(BetterAuthRefused.make(refused))

/**
 * The two forms on a stand-in for Better Auth's client, in a registry with their submits mounted, as the page mounts
 * them, each with its boxes on screen. `signedIn` counts the times the page asked who is signed in.
 */
const page = (answers: Partial<Answers>) => {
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
        asked.push({ call: "signIn", sent })
        return answering.signIn
      }),
    signUp: (sent) =>
      Effect.suspend(() => {
        asked.push({ call: "signUp", sent })
        return answering.signUp
      }),
    signOut: Effect.void,
    createOrganization: (sent) =>
      Effect.suspend(() => {
        asked.push({ call: "createOrganization", sent })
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
  const registry = AtomRegistry.make()
  registry.mount(forms.signInForm.submit)
  registry.mount(forms.signUpForm.submit)
  const signIn = new FormApi({
    ...forms.signInForm.options({}),
    ...forms.signInForm.saving((submission) => registry.set(forms.signInForm.submit, submission))
  })
  signIn.mount()
  A.forEach(["email", "password"] as const, (name) => new FieldApi({ form: signIn, name }).mount())
  const signUp = new FormApi({
    ...forms.signUpForm.options({}),
    ...forms.signUpForm.saving((submission) => registry.set(forms.signUpForm.submit, submission))
  })
  signUp.mount()
  const signUpOrder = ["name", "email", "password", "organization"] as const
  A.forEach(signUpOrder, (name) => new FieldApi({ form: signUp, name }).mount())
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
}

type Page = ReturnType<typeof page>

/** Presses Sign in on what was typed, and waits for Better Auth's answer. */
const signedInWith = Effect.fn("signedInWith")(function* ({
  opened,
  typed
}: {
  readonly opened: Page
  readonly typed: SignInForm.Encoded
}): Effect.fn.Return<Page> {
  opened.signIn.setFieldValue("email", typed.email)
  opened.signIn.setFieldValue("password", typed.password)
  yield* Effect.promise(() => opened.signIn.handleSubmit())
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
}): Effect.fn.Return<Page> {
  opened.signUp.setFieldValue("name", typed.name)
  opened.signUp.setFieldValue("email", typed.email)
  opened.signUp.setFieldValue("password", typed.password)
  opened.signUp.setFieldValue("organization", typed.organization)
  yield* Effect.promise(() => opened.signUp.handleSubmit())
  // The form's own check refused the press: nothing was sent, and nothing is waited for.
  if (!AsyncResult.isInitial(opened.registry.get(opened.forms.signUpForm.submit))) {
    yield* Effect.exit(
      AtomRegistry.getResult(opened.registry, opened.forms.signUpForm.submit, { suspendOnWaiting: true })
    )
  }
  return opened
})

/** The sentence said of a form, with no reference: a refusal's. */
const saidOn = (sentence: string) => FormSentence.make({ sentence, reference: O.none() })

describe("signing in, through a stand-in for Better Auth", () => {
  it.effect(
    "marks the boxes on Sign in and asks Better Auth nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { signIn, asked } = yield* signedInWith({ opened: page({}), typed: { email: "", password: "" } })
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { signIn, asked, signedIn } = yield* signedInWith({
        opened: page({}),
        typed: {
          email: " dana@example-works.test ",
          password: "local-test-password"
        }
      })
      expect(asked).toEqual([
        {
          call: "signIn",
          sent: Credentials.make({ email: "dana@example-works.test", password: "local-test-password" })
        }
      ])
      expect(signedIn.times).toBe(1)
      expect(signIn.state.errorMap.onSubmit).toBeUndefined()
    })
  )

  it.effect(
    "says a wrong email or password of the form in Better Auth's sentence, on neither box",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      quiet()
      const wrong = page({
        signIn: refusal({
          status: O.some(401),
          code: O.some("INVALID_EMAIL_OR_PASSWORD"),
          sentence: O.some("Invalid email or password")
        })
      })
      const { signIn, signedIn } = yield* signedInWith({ opened: wrong, typed: signInTyped({}) })
      expect(signIn.state.errorMap.onSubmit).toEqual(saidOn("Invalid email or password"))
      expect(signIn.getFieldMeta("email")?.errorMap.onSubmit).toBeUndefined()
      expect(signIn.getFieldMeta("password")?.errorMap.onSubmit).toBeUndefined()
      expect(signedIn.times).toBe(0)
    })
  )

  it.effect(
    "says too many attempts, and a refusal with no sentence worth reading, in the page's own words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      quiet()
      const limited = yield* signedInWith({
        opened: page({ signIn: refusal({ status: O.some(429), sentence: O.some("Too many requests") }) }),
        typed: signInTyped({})
      })
      expect(limited.signIn.state.errorMap.onSubmit).toEqual(
        saidOn("Too many attempts. Wait a minute, then try again.")
      )
      const unanswered = yield* signedInWith({
        opened: page({ signIn: refusal({ status: O.none(), sentence: O.none() }) }),
        typed: signInTyped({})
      })
      expect(unanswered.signIn.state.errorMap.onSubmit).toEqual(saidOn("Something went wrong. Try again."))
    })
  )

  it.effect(
    "signs in as a test account through the same form's submit, its refusal said under the form shown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      quiet()
      const opened = page({ signIn: refusal({ status: O.some(401), sentence: O.some("Invalid email or password") }) })
      // The page shows the sign-up form; the test account's button is pressed.
      opened.registry.set(opened.forms.signInForm.submit, {
        values: { email: "marcus@example-works.test", password: "local-test-password" },
        form: opened.signUp
      })
      yield* Effect.exit(
        AtomRegistry.getResult(opened.registry, opened.forms.signInForm.submit, { suspendOnWaiting: true })
      )
      expect(opened.asked).toEqual([
        {
          call: "signIn",
          sent: Credentials.make({ email: "marcus@example-works.test", password: "local-test-password" })
        }
      ])
      expect(opened.signUp.state.errorMap.onSubmit).toEqual(saidOn("Invalid email or password"))
      expect(opened.signIn.state.errorMap.onSubmit).toBeUndefined()
    })
  )
})

describe("signing up, through a stand-in for Better Auth", () => {
  it.effect(
    "marks every box on Create account, focuses the first, and asks Better Auth nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const opened = yield* signedUpWith({
        opened: page({}),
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { asked, signedIn, signUp } = yield* signedUpWith({ opened: page({}), typed: signUpTyped({}) })
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp", "createOrganization"])
      expect(A.get(asked, 0)).toEqual(
        O.some({
          call: "signUp",
          sent: NewAccount.make({
            name: "Rosa Lindqvist",
            email: "rosa@lindqvist-tools.test",
            password: "a long new password"
          })
        })
      )
      const organization = O.flatMap(A.get(asked, 1), (entry) =>
        entry.call === "createOrganization" ? O.some(entry.sent) : O.none()
      )
      expect(O.map(organization, (sent) => sent.name)).toEqual(O.some("Lindqvist Tools"))
      expect(O.exists(organization, (sent) => /^lindqvist-tools-[0-9a-f]{6}$/.test(sent.slug))).toBe(true)
      expect(signedIn.times).toBe(1)
      expect(signUp.state.errorMap.onSubmit).toBeUndefined()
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
      sentence: "User already exists."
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
    }: (typeof fieldRefusals)[number]): Effect.fn.Return<void> {
      quiet()
      const { signUp, asked, signedIn, focused } = yield* signedUpWith({
        opened: page({ signUp: refusal({ status: O.some(status), code: O.some(code), sentence: O.some(sentence) }) }),
        typed: signUpTyped({})
      })
      expect(signUp.state.errorMap.onSubmit).toBeUndefined()
      expect(signUp.getFieldMeta(field)?.errorMap.onSubmit).toBe(sentence)
      expect(signUp.getFieldMeta(otherField)?.errors).toEqual([])
      expect(focused).toEqual([field])
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp"])
      expect(signedIn.times).toBe(0)
    })
  )

  it.effect(
    "says sign-up refusals with other codes or no code of the form, on neither box",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      quiet()
      const refusals = [
        { code: O.none(), sentence: "User already exists. Use another email." },
        { code: O.some("INVALID_EMAIL_OR_PASSWORD"), sentence: "Invalid email or password" },
        {
          code: O.some("FUTURE_REFUSAL"),
          sentence: "This password appears in known data breaches, so it is easy to guess. Choose a different one."
        },
        {
          code: O.none(),
          sentence:
            "New accounts are not open here. Ask the person who runs this app to add your email, then try again."
        }
      ]
      for (const { code, sentence } of refusals) {
        const { signUp, asked, signedIn, focused } = yield* signedUpWith({
          opened: page({ signUp: refusal({ status: O.some(422), code, sentence: O.some(sentence) }) }),
          typed: signUpTyped({})
        })
        expect(signUp.state.errorMap.onSubmit).toEqual(saidOn(sentence))
        expect(signUp.getFieldMeta("email")?.errorMap.onSubmit).toBeUndefined()
        expect(signUp.getFieldMeta("password")?.errorMap.onSubmit).toBeUndefined()
        expect(focused).toEqual([])
        expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp"])
        expect(signedIn.times).toBe(0)
      }
    })
  )

  it.effect(
    "says a refused organization of the form, the account made, and does not ask who is signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      quiet()
      const { signUp, asked, signedIn } = yield* signedUpWith({
        opened: page({
          createOrganization: refusal({ status: O.some(400), sentence: O.some("Organization already exists") })
        }),
        typed: signUpTyped({})
      })
      expect(A.map(asked, (entry) => entry.call)).toEqual(["signUp", "createOrganization"])
      expect(signUp.state.errorMap.onSubmit).toEqual(saidOn("Organization already exists"))
      expect(signedIn.times).toBe(0)
    })
  )
})

describe("what is said of a failure that is no refusal", () => {
  it("says a defect as every screen does, and an interrupt as nothing", () => {
    quiet()
    expect(signInForm.refusal(Cause.die("boom"))).toEqual(
      saidOfForm("It may not have gone through. Reload the page to see what is stored before trying again.")
    )
    expect(signUpForm.refusal(Cause.interrupt())).toEqual(noProblems)
  })
})
