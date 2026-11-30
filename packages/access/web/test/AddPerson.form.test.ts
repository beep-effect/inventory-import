/**
 * The Add person form on Node: its blanks, what it says of each box, its parity with the contract's own reading of
 * the two boxes (the rule the screen ran before it sent, `S.decodeEffect(AddPerson)`, which the form's codec replaces),
 * each failure of adding a person put where the person can repair it, and a Save through the write with a stand-in
 * for the people endpoint.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { AddPerson, AddPersonOutcome } from "@inventory/access-contract/People/People.payload"
import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AccessClient } from "@inventory/access-web/Access"
import type { AddPersonForm } from "@inventory/access-web/AddPerson"
import { addOpen, addPersonForm, emailMissing, emailRefused, roleRefused } from "@inventory/access-web/AddPerson"
import { provideApi } from "@inventory/client/Api"
import { notSentElsewhere } from "@inventory/client/MemberAtoms"
import { installFailureReporting, sayError } from "@inventory/client/SayError"
import { FormSentence, Problems, noProblems, saidOfForm } from "@inventory/form/Form"
import { drawnIn } from "@inventory/form/FormHook"
import { Forbidden } from "@inventory/kernel/AccessError"
import { MemberId, TraceId, referenceHeader } from "@inventory/kernel/Ids"

const form = addPersonForm

/** What the two boxes hold, typed: the email as typed, and the role the dialog opens with unless another is given. */
const typed = (values: Partial<AddPersonForm.Encoded>): AddPersonForm.Encoded => form.blank(values)

/** Problems said on boxes, none of the form. */
const onBoxes = (fields: Readonly<Record<string, string>>): Problems => Problems.make({ form: O.none(), fields })

// `sayError` writes each failure to the console for whoever is debugging; the tests read only its words.
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => undefined)

describe("the form opens from its blanks", () => {
  it("opens with no email and the editor role, as the dialog did", () => {
    expect(form.blank({})).toEqual({ email: "", role: "editor" })
  })
})

describe("what each box says", () => {
  it("says an empty email, or one of spaces only, in the contract's sentence", () => {
    assertFailure(form.read(typed({ email: "" })), onBoxes({ email: emailMissing }))
    assertFailure(form.read(typed({ email: "   " })), onBoxes({ email: emailMissing }))
  })

  it("says an email the contract does not read as one", () => {
    for (const email of ["dana", "dana@", "@example.test", "dana @example.test", "a@b@c.test"]) {
      assertFailure(form.read(typed({ email })), onBoxes({ email: emailRefused }))
    }
  })

  it("says every problem at once: a role that is no role beside a bad email", () => {
    const validated = form.validator["~standard"].validate({ email: "", role: "owner" })
    expect(validated).toMatchObject({
      issues: [
        { path: ["email"], message: emailMissing },
        { path: ["role"], message: roleRefused }
      ]
    })
  })

  it("reads a good email and role into the AddPerson that is sent, trimmed and lower-cased", () => {
    assertSuccess(
      form.read(typed({ email: "  Sam@Example.TEST ", role: "viewer" })),
      AddPerson.make({ email: AccountEmail.make("sam@example.test"), role: "viewer" })
    )
  })
})

describe("parity with the contract's reading of the two boxes", () => {
  const contract = S.decodeUnknownResult(AddPerson)
  const longest = `${Str.repeat(249)("a")}@b.co`
  const cases: ReadonlyArray<AddPersonForm.Encoded> = [
    typed({ email: "" }),
    typed({ email: "   " }),
    typed({ email: "dana" }),
    typed({ email: "dana@" }),
    typed({ email: "dana @example.test" }),
    typed({ email: "a@b@c.test" }),
    typed({ email: `${longest}x` }),
    typed({ email: longest }),
    typed({ email: "elena@sample-supply.test" }),
    typed({ email: "  Nobody@Example.test ", role: "viewer" }),
    typed({ email: "DANA@EXAMPLE-WORKS.TEST", role: "admin" })
  ]

  it("refuses what the contract refuses and sends what it reads, on the same typed values", () => {
    for (const values of cases) {
      // None for a refusal, the payload for a reading: the two agree on both at once.
      expect(Result.getSuccess(form.read(values)), values.email).toEqual(Result.getSuccess(contract(values)))
    }
    expect(A.getSomes(A.map(cases, (values) => Result.getSuccess(form.read(values)))).length).toBe(4)
  })

  it("refuses both boxes at once where the contract refuses both", () => {
    const both = { email: "", role: "owner" }
    const validated = form.validator["~standard"].validate(both)
    assertTrue(contract(both).pipe(Result.isFailure))
    expect(validated).toMatchObject({ issues: [{ path: ["email"] }, { path: ["role"] }] })
  })

  it("says an empty email and a missing role in the contract's own sentences", () => {
    const formatted = Result.match(S.decodeUnknownResult(AddPerson, { errors: "all" })({}), {
      onFailure: (error) => A.map(SchemaIssue.makeFormatterStandardSchemaV1()(error.issue).issues, (i) => i.message),
      onSuccess: () => A.empty<string>()
    })
    expect(formatted).toEqual([emailMissing, roleRefused])
  })

  it("says a bad email as the app says the server's refusal of it", () => {
    quiet()
    const refused = HttpApiError.BadRequestProblem.make({
      errors: [{ path: ["payload", "email"], message: "Expected a string matching the pattern" }]
    })
    expect(sayError(refused, { fields: {} }).sentence).toBe(emailRefused)
  })
})

describe("each failure of adding a person, where it can be repaired", () => {
  it("puts an email nobody signed up with on the email box, the problem and then what to do", () => {
    const noAccount = AddPersonProblem.make({
      kind: "noAccount",
      problem: "Nobody has signed up with nobody@example.test yet.",
      todo: "Ask them to create an account, then add them here."
    })
    expect(form.refusal(Cause.fail(noAccount))).toEqual(
      onBoxes({
        email: "Nobody has signed up with nobody@example.test yet. Ask them to create an account, then add them here."
      })
    )
  })

  it("puts a member who is already there with another role on the email box", () => {
    const alreadyMember = AddPersonProblem.make({
      kind: "alreadyMember",
      problem: "Sam Okafor is already in Example Works as an editor.",
      todo: "Change their role in the list instead."
    })
    expect(form.refusal(Cause.fail(alreadyMember))).toEqual(
      onBoxes({ email: "Sam Okafor is already in Example Works as an editor. Change their role in the list instead." })
    )
  })

  it("puts the server's refusal of a box on that box, in the app's words", () => {
    quiet()
    const refused = (path: ReadonlyArray<string>) =>
      form.refusal(Cause.fail(HttpApiError.BadRequestProblem.make({ errors: [{ path, message: "Expected" }] })))
    expect(refused(["payload", "email"])).toEqual(onBoxes({ email: emailRefused }))
    expect(refused(["payload", "role"])).toEqual(onBoxes({ role: "Role was not accepted. Check it and try again." }))
    expect(refused(["params", "memberId"])).toEqual(saidOfForm("Member id was not accepted. Check it and try again."))
  })

  it("hands the app's log one line for a refused request, however many boxes it names", () => {
    const handed: Array<unknown> = []
    installFailureReporting({ failure: (error) => handed.push(error), defect: () => O.none() })
    const refused = HttpApiError.BadRequestProblem.make({
      errors: [
        { path: ["payload", "email"], message: "Expected" },
        { path: ["payload", "role"], message: "Expected" }
      ]
    })
    form.refusal(Cause.fail(refused))
    installFailureReporting({ failure: () => undefined, defect: () => O.none() })
    expect(handed).toEqual([refused])
  })

  it("says a refused request that names no box of the form, in the app's words", () => {
    quiet()
    expect(form.refusal(Cause.fail(HttpApiError.BadRequestProblem.make({})))).toEqual(
      saidOfForm("Something in it was not accepted. Reload the page and try again.")
    )
  })

  it("says any other failure of the form: a role that does not allow it, a switch of organization, a defect", () => {
    quiet()
    const forbidden = Forbidden.make({
      reason: "You are an editor. Adding people needs the admin role.",
      required: "admin"
    })
    expect(form.refusal(Cause.fail(forbidden))).toEqual(
      saidOfForm("You are an editor. Adding people needs the admin role.")
    )
    expect(form.refusal(Cause.fail(notSentElsewhere()))).toEqual(saidOfForm(notSentElsewhere().reason))
    expect(form.refusal(Cause.die("boom"))).toEqual(
      saidOfForm("It may not have gone through. Reload the page to see what is stored before trying again.")
    )
    expect(form.refusal(Cause.interrupt())).toEqual(noProblems)
  })

  it("says a failure on our side with its reference, and a refusal without one", () => {
    quiet()
    const request = HttpClientRequest.post("http://localhost/api/v1/people")
    const died = new HttpClientError.HttpClientError({
      reason: new HttpClientError.StatusCodeError({
        request,
        response: HttpClientResponse.fromWeb(
          request,
          new Response(null, { status: 500, headers: { [referenceHeader]: served } })
        )
      })
    })
    expect(form.refusal(Cause.fail(died))).toEqual(
      Problems.make({
        form: O.some(FormSentence.make({ sentence: ourSideSentence, reference: O.some(served) })),
        fields: {}
      })
    )
    const forbidden = Forbidden.make({
      reason: "You are an editor. Adding people needs the admin role.",
      required: "admin"
    })
    expect(O.flatMap(form.refusal(Cause.fail(forbidden)).form, (said) => said.reference)).toEqual(O.none())
  })
})

/** The reference a dying handler's answer carries. */
const served = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")

/** What the app says of a failure on our side. */
const ourSideSentence = "It may not have gone through. Reload the page to see what is stored before trying again."

/** A person as the endpoint answers an add. */
const sam = Person.make({
  memberId: MemberId.make("mem_sam"),
  name: "Sam Okafor",
  email: O.some(AccountEmail.make("sam@example.test")),
  role: "viewer",
  joinedAt: O.none()
})

/** The access groups of the API, as the browser's client is made from them. */
const accessGroups = HttpApi.make("access").add(IdentityApi).add(PeopleApi).add(ActivityApi)

/** The `AddPerson` a request carries, read from its JSON body. */
const payloadOf = (request: HttpClientRequest.HttpClientRequest): O.Option<AddPerson> =>
  P.hasProperty(request.body, "body") && request.body.body instanceof Uint8Array
    ? S.decodeOption(S.fromJsonString(AddPerson))(new TextDecoder().decode(request.body.body))
    : O.none()

/**
 * The form as the dialog holds it, in a registry whose people endpoint answers `outcome` over HTTP and keeps what it
 * was sent: the browser's typed client over a stand-in for the network, the form mounted with its two boxes on screen
 * and the submit atom mounted, as the screen mounts it.
 */
const opened = (outcome: Result.Result<Person, AddPersonProblem>) =>
  outcome.pipe(
    S.encodeEffect(S.toCodecJson(AddPersonOutcome)),
    Effect.orDie,
    Effect.map((body) => Response.json(body)),
    answering
  )

/** The form as `opened` holds it, over an endpoint that gives `answer` to every request. */
const answering = (answer: Effect.Effect<Response>) => {
  const sent: Array<O.Option<AddPerson>> = []
  const network = HttpClient.make((request) =>
    answer.pipe(
      Effect.map((response) => {
        sent.push(payloadOf(request))
        return HttpClientResponse.fromWeb(request, response)
      })
    )
  )
  const client = Layer.effect(AccessClient, HttpApiClient.make(accessGroups, { baseUrl: "http://localhost" })).pipe(
    Layer.provide(Layer.succeed(HttpClient.HttpClient)(network))
  )
  const registry = AtomRegistry.make({ initialValues: [provideApi(client)] })
  registry.mount(form.submit)
  registry.mount(addOpen)
  registry.set(addOpen, true)
  const api = new FormApi({
    ...form.options({}),
    ...form.saving((submission) => registry.set(form.submit, submission))
  })
  api.mount()
  new FieldApi({ form: api, name: "email" }).mount()
  new FieldApi({ form: api, name: "role" }).mount()
  // Where the dialog draws the form, as the boxes are drawn: Email, then Role. Node has no document, so its first
  // marked box is the first of the two TanStack holds a problem for, and focusing it is written down.
  const focused: Array<string> = []
  drawnIn(api, () =>
    O.map(
      A.findFirst(["email", "role"] as const, (name) =>
        O.exists(O.fromUndefinedOr(api.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => focused.push(name) })
    )
  )
  return { api, registry, sent, focused }
}

type Opened = ReturnType<typeof answering>

/** Presses Add on what was typed, and waits for the answer. */
const saved = Effect.fn("saved")(function* (opened: Opened): Effect.fn.Return<Opened> {
  yield* Effect.promise(() => opened.api.handleSubmit())
  yield* Effect.exit(AtomRegistry.getResult(opened.registry, form.submit, { suspendOnWaiting: true }))
  return opened
})

describe("Save, through the people endpoint", () => {
  it.effect(
    "marks a bad email on Save and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { api, sent, focused } = opened(Result.succeed(sam))
      api.setFieldValue("email", "dana")
      yield* Effect.promise(() => api.handleSubmit())
      expect(api.getFieldMeta("email")?.errors).toMatchObject([{ message: emailRefused }])
      expect(sent).toEqual([])
      // Benjamin, 2026-11-29: focus goes to the first marked box.
      expect(focused).toEqual(["email"])
    })
  )

  it.effect(
    "puts the endpoint's answer that nobody signed up with the email on the email box, the dialog open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const problem = AddPersonProblem.make({
        kind: "noAccount",
        problem: "Nobody has signed up with nobody@example.test yet.",
        todo: "Ask them to create an account, then add them here."
      })
      const nobody = opened(Result.fail(problem))
      nobody.api.setFieldValue("email", " Nobody@Example.test")
      const { api, registry, sent, focused } = yield* saved(nobody)
      expect(sent).toEqual([
        O.some(AddPerson.make({ email: AccountEmail.make("nobody@example.test"), role: "editor" }))
      ])
      expect(api.getFieldMeta("email")?.errorMap.onSubmit).toBe(`${problem.problem} ${problem.todo}`)
      expect(focused).toEqual(["email"])
      expect(registry.get(addOpen)).toBe(true)
      api.setFieldValue("email", "sam@example.test")
      expect(api.getFieldMeta("email")?.errorMap.onSubmit).toBeUndefined()
    })
  )

  it.effect(
    "says a failure on our side of the form with the reference the server answered, the dialog open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      quiet()
      const failing = answering(
        Effect.succeed(new Response(null, { status: 500, headers: { [referenceHeader]: served } }))
      )
      failing.api.setFieldValue("email", "sam@example.test")
      const { api, registry } = yield* saved(failing)
      expect(api.state.errorMap.onSubmit).toEqual(
        FormSentence.make({ sentence: ourSideSentence, reference: O.some(served) })
      )
      expect(api.getFieldMeta("email")?.errorMap.onSubmit).toBeUndefined()
      expect(registry.get(addOpen)).toBe(true)
    })
  )

  it.effect(
    "adds the person, sending the email trimmed and lower-cased, and closes the dialog",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const adding = opened(Result.succeed(sam))
      adding.api.setFieldValue("email", "  Sam@Example.test ")
      const { api, registry, sent } = yield* saved(adding)
      expect(sent).toEqual([O.some(AddPerson.make({ email: AccountEmail.make("sam@example.test"), role: "editor" }))])
      expect(registry.get(addOpen)).toBe(false)
      expect(api.state.errorMap.onSubmit).toBeUndefined()
    })
  )
})
