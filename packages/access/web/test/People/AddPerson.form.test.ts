/**
 * The Add person form ({@link addPersonForm}) on Node: its blanks, what it says of each box, its parity with the
 * {@link AddPerson} contract's own reading of the two boxes (the rule the screen ran before it sent,
 * `S.decodeEffect(AddPerson)`, which the form's codec replaces), each failure of adding a person put where the
 * person can repair it, and a Save through the write with a stand-in for the people endpoint.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { AddPerson, AddPersonOutcome } from "@inventory/access-contract/People/People.payload"
import { PeopleWritePath } from "@inventory/access-contract/People/PeopleWritePath.read"
import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { submitForm } from "@inventory/access-web/Access/AccessForms.runtime"
import { emailRefused } from "@inventory/access-web/Access/AuthWords.data"
import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { addOpen, people, peoplePage, refreshAfterAdd } from "@inventory/access-web/People/People.atoms"
import { notSentElsewhere } from "@inventory/client/Member.runtime"
import { sayError } from "@inventory/client/SayError.rules"
import { installFailureReporting } from "@inventory/client/SayError.runtime"
import { drawnIn } from "@inventory/form/FormFocus.browser"
import { FormSentence } from "@inventory/form/values/FormSentence.value"
import { Problems, noProblems, saidOfForm } from "@inventory/form/values/Problems.value"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, TraceId, UserId, referenceHeader } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DisplayName, Sentence } from "@inventory/kernel/Text"

import type { AddPersonForm } from "../../src/People/AddPerson.form.ts"
import { addPersonForm, emailMissing, roleRefused } from "../../src/People/AddPerson.form.ts"
import { accessRegistry, auditModel, mount } from "../Fixtures.ts"

// The form toasts through the kit and the client's `Toast.browser.ts` through ui-sdk's own: both get the same stub,
// whose `success` this test reads.
const success = vi.hoisted(() => vi.fn(() => "1"))
const toastStub = vi.hoisted(() =>
  Object.assign(
    vi.fn(() => "1"),
    {
      success,
      info: vi.fn(() => "1"),
      warning: vi.fn(() => "1"),
      error: vi.fn(() => "1"),
      loading: vi.fn(() => "1"),
      promise: vi.fn(() => "1"),
      update: vi.fn(() => true),
      dismiss: vi.fn()
    }
  )
)
vi.mock("@inventory/ui/components/toast", () => ({ toast: toastStub, Toaster: () => null }))
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastStub }))
vi.mock("@inventory/ui/ListTable.component", () => ({ ListTable: () => null }))

type PressFailure = Effect.Error<ReturnType<typeof submitForm>>

const form = addPersonForm

/**
 * {@link AddPersonForm.Encoded} holds the email as typed and the dialog's default role unless another is given.
 */
const typed = (values: Partial<AddPersonForm.Encoded>): AddPersonForm.Encoded => form.blank(values)

/** {@link Problems} for individual boxes with no form-wide error. */
const onBoxes = (fields: R.ReadonlyRecord<string, string>): Problems => Problems.make({ fields })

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

  it.each(["dana", "dana@", "@example.test", "dana @example.test", "a@b@c.test", "dana@localhost"])(
    "says an email the contract does not read as one: %j",
    (email) => assertFailure(form.read(typed({ email })), onBoxes({ email: emailRefused }))
  )

  it("says every problem at once: a role that is no role beside a bad email", () => {
    const both = { email: "", role: "owner" }
    const contract = AddPerson.decodeUnknownResult(both, { errors: "all" })
    assertFailure(
      Result.mapError(contract, (error) =>
        A.map(SchemaIssue.makeFormatterStandardSchemaV1()(error.issue).issues, (issue) => issue.path)
      ),
      [["email"], ["role"]]
    )
    const validated = form.validator["~standard"].validate(both)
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
      AddPerson.make({ email: Result.getOrThrow(AccountEmail.decodeResult("sam@example.test")), role: "viewer" })
    )
  })
})

describe("parity with the contract's reading of the two boxes", () => {
  const contract = AddPerson.decodeUnknownResult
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

  it.each(cases)("matches the contract for $email as $role", (values) => {
    const expected = Result.getSuccess(contract(values))
    const actual = Result.getSuccess(form.read(values))
    O.match(expected, { onNone: () => assertNone(actual), onSome: (payload) => assertSome(actual, payload) })
  })

  it("accepts the four valid contract examples", () => {
    expect(A.filterMap(cases, (values) => form.read(values)).length).toBe(4)
  })

  it("says an empty email and a missing role in the contract's own sentences", () => {
    const formatted = Result.match(AddPerson.decodeUnknownResult({}, { errors: "all" }), {
      onFailure: (error) => A.map(SchemaIssue.makeFormatterStandardSchemaV1()(error.issue).issues, (i) => i.message),
      onSuccess: () => A.empty<string>()
    })
    expect(formatted).toEqual([emailMissing, roleRefused])
  })

  it("says a bad email as the app says the server's refusal of it", () => {
    const refused = HttpApiError.BadRequestProblem.make({
      errors: [{ path: ["payload", "email"], message: "Expected a string matching the pattern" }]
    })
    expect(sayError(refused, { fields: {} }).sentence).toBe(emailRefused)
  })
})

describe("each failure of adding a person, where it can be repaired", () => {
  it("puts an email nobody signed up with on the email box, the problem and then what to do", () => {
    const noAccount = AddPersonProblem.make({
      kind: "NoAccount",
      problem: Redacted.make("Nobody has signed up with nobody@example.test yet."),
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
      kind: "AlreadyMember",
      problem: Redacted.make("Sam Okafor is already in Example Works as an editor."),
      todo: "Change their role in the list instead."
    })
    expect(form.refusal(Cause.fail(alreadyMember))).toEqual(
      onBoxes({ email: "Sam Okafor is already in Example Works as an editor. Change their role in the list instead." })
    )
  })

  it("puts the server's refusal of a box on that box, in the app's words", () => {
    const refused = (path: ReadonlyArray<string>) =>
      form.refusal(Cause.fail(HttpApiError.BadRequestProblem.make({ errors: [{ path, message: "Expected" }] })))
    expect(refused(["payload", "email"])).toEqual(onBoxes({ email: emailRefused }))
    expect(refused(["payload", "role"])).toEqual(onBoxes({ role: "Role was not accepted. Check it and try again." }))
    expect(refused(["params", "memberId"])).toEqual(saidOfForm("Member id was not accepted. Check it and try again."))
  })

  it.effect(
    "hands the app's log one line for a refused request, however many boxes it names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const handed: Array<unknown> = []
      const refused = HttpApiError.BadRequestProblem.make({
        errors: [
          { path: ["payload", "email"], message: "Expected" },
          { path: ["payload", "role"], message: "Expected" }
        ]
      })
      const report = Effect.sync(() => form.refusal(Cause.fail(refused)))
      const stopped = yield* Effect.acquireUseRelease(
        Effect.sync(() => installFailureReporting({ failure: (error) => handed.push(error), defect: () => O.none() })),
        () => report.pipe(Effect.andThen(Effect.die(Invariant.make({ message: "refusal test defect" })))),
        () => Effect.sync(() => installFailureReporting({ failure: () => undefined, defect: () => O.none() }))
      ).pipe(Effect.exit)
      expect(Exit.hasDies(stopped)).toBe(true)
      yield* report
      expect(handed).toEqual([refused])
    })
  )

  it("says a refused request that names no box of the form, in the app's words", () => {
    expect(form.refusal(Cause.fail(HttpApiError.BadRequestProblem.make({})))).toEqual(
      saidOfForm("Something in it was not accepted. Reload the page and try again.")
    )
  })

  it("says any other failure of the form: a role that does not allow it, a switch of organization, a defect", () => {
    const forbidden = Forbidden.make({
      detail: AccessReason.cases.MemberRole.make({ role: "editor", organization: "Example Works", required: "admin" }),
      required: "admin"
    })
    expect(form.refusal(Cause.fail(forbidden))).toEqual(
      saidOfForm("You are a editor in Example Works. This needs the admin role: ask an admin there.")
    )
    expect(form.refusal(Cause.fail(notSentElsewhere()))).toEqual(saidOfForm(notSentElsewhere().reason))
    expect(form.refusal(Cause.die("boom"))).toEqual(
      saidOfForm("It may not have gone through. Reload the page to see what is stored before trying again.")
    )
    expect(form.refusal(Cause.interrupt())).toEqual(noProblems)
  })

  it("says a failure on our side with its reference, and a refusal without one", () => {
    const request = HttpClientRequest.post("http://localhost/api/v1/people")
    const died = new HttpClientError.HttpClientError({
      reason: new HttpClientError.StatusCodeError({
        request,
        response: HttpClientResponse.fromWeb(
          request,
          new Response(null, { status: 500, headers: R.singleton(referenceHeader, served) })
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
      detail: AccessReason.cases.MemberRole.make({ role: "editor", organization: "Example Works", required: "admin" }),
      required: "admin"
    })
    form.refusal(Cause.fail(forbidden)).form.pipe(
      O.flatMap((said) => said.reference),
      assertNone
    )
  })
})

/** The reference a dying handler's answer carries in {@link referenceHeader}. */
const served = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")

/** What {@link sayError} says of a failure on our side. */
const ourSideSentence = "It may not have gone through. Reload the page to see what is stored before trying again."

/** A {@link Person} as the endpoint answers an add. */
const sam = Person.make({
  memberId: MemberId.make("mem_sam"),
  userId: UserId.makeOption("usr_sam"),
  name: "Sam Okafor",
  email: AccountEmail.decodeOption("sam@example.test"),
  role: "viewer",
  joinedAt: O.none()
})

const addedSam = Activity.json.make({
  id: ActivityId.make("b1f05f3b-ea49-4b81-8800-1908e74824f9"),
  organizationId: OrganizationId.make("org_prairie"),
  actorId: MemberId.make("mem_dana"),
  actorName: DisplayName.make("Dana"),
  action: "Person added",
  detail: "Sam Okafor added as viewer",
  reference: O.none(),
  agent: O.none(),
  operator: O.none(),
  createdAt: DateTime.makeUnsafe("2026-11-30T10:00:00Z")
})

/** The {@link AddPerson} a request carries, read from its JSON body. */
const payloadOf = (request: HttpClientRequest.HttpClientRequest): O.Option<AddPerson> =>
  request.body instanceof HttpBody.Uint8Array
    ? S.decodeOption(S.fromJsonString(AddPerson))(new TextDecoder().decode(request.body.body))
    : O.none()

/**
 * The form as the dialog holds it, in a registry whose people endpoint answers `outcome` over HTTP and keeps
 * what it was sent: the browser's typed client over a stand-in for the network, the form mounted with its two
 * boxes on screen and the submit atom mounted, as the screen mounts it.
 *
 * **Details**
 *
 * {@link AddPersonOutcome} encodes the reply for the stored write path configured by {@link answeringAs}.
 */
const opened = (outcome: Result.Result<Person, AddPersonProblem>) =>
  outcome.pipe(
    S.encodeEffect(S.toCodecJson(AddPersonOutcome)),
    Effect.orDie,
    Effect.map((body) => Response.json(body)),
    answering
  )

const makeForm = (registry: AtomRegistry.AtomRegistry) => {
  const api = new FormApi({
    ...form.options({}),
    ...form.saving((submission) => registry.set(form.submitOf(api), submission))
  })
  return api
}

interface Opened {
  readonly api: ReturnType<typeof makeForm>
  readonly registry: AtomRegistry.AtomRegistry
  readonly sent: ReadonlyArray<O.Option<AddPerson>>
  readonly focused: ReadonlyArray<string>
  readonly routes: ReadonlyArray<string>
  readonly addArrived: Deferred.Deferred<void>
  readonly readsRefreshed: Deferred.Deferred<void>
}

/**
 * Returns the {@link Opened} form for the given {@link PeopleWritePath}. The test network holds the write until
 * `answer` completes and serves updated People and Activity lists on refresh. {@link opened} uses the Stored writer.
 */
const answeringAs = (writer: PeopleWritePath) =>
  Effect.fn("AddPersonTest.answering")(function* (
    answer: Effect.Effect<Response>
  ): Effect.fn.Return<Opened, never, Scope.Scope> {
    const sent: Array<O.Option<AddPerson>> = []
    const routes: Array<string> = []
    const addArrived = yield* Deferred.make<void>()
    const readsRefreshed = yield* Deferred.make<void>()
    const refreshed: Array<string> = []
    const peopleBody = yield* Person.Collection.JsonValue.encodeEffect([sam]).pipe(Effect.orDie)
    const model = auditModel(
      Effect.fnUntraced(function* (): Effect.fn.Return<AuditTrail> {
        routes.push("AuditTrail")
        if (A.filter(routes, (route) => route === "AuditTrail").length === 1) return []
        refreshed.push("AuditTrail")
        if (refreshed.length === 2) yield* Deferred.succeed(readsRefreshed, undefined)
        return [addedSam]
      })
    )
    const network = HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest,
        url: URL
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        const route = `${request.method} ${url.pathname}`
        routes.push(route)
        if (url.pathname === "/api/v1/people/write-path") {
          return HttpClientResponse.fromWeb(request, Response.json(writer))
        }
        if (request.method === "GET") {
          if (A.filter(routes, (seen) => seen === route).length === 2) {
            refreshed.push(route)
            if (refreshed.length === 2) yield* Deferred.succeed(readsRefreshed, undefined)
            return HttpClientResponse.fromWeb(request, Response.json(peopleBody))
          }
          return HttpClientResponse.fromWeb(request, Response.json([]))
        }
        sent.push(payloadOf(request))
        yield* Deferred.succeed(addArrived, undefined)
        const response = yield* answer
        return HttpClientResponse.fromWeb(request, response)
      })
    )
    const registry = yield* accessRegistry({ network, model, initialValues: [] })
    yield* AtomRegistry.mount(registry, addOpen)
    yield* AtomRegistry.mount(registry, refreshAfterAdd)
    registry.set(addOpen, true)
    const api = makeForm(registry)
    yield* AtomRegistry.mount(registry, form.submitOf(api))
    yield* mount(api.mount)
    yield* mount(() => new FieldApi({ form: api, name: "email" }).mount())
    yield* mount(() => new FieldApi({ form: api, name: "role" }).mount())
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
    return { api, registry, sent, focused, routes, addArrived, readsRefreshed }
  })

const answering = answeringAs(PeopleWritePath.cases.Stored.make({}))

/** Presses Add through {@link submitForm} and waits for the form’s submit atom to return a result. */
const saved = Effect.fn("saved")(function* (opened: Opened): Effect.fn.Return<Opened, PressFailure> {
  yield* submitForm(() => opened.api.handleSubmit())
  yield* Effect.exit(AtomRegistry.getResult(opened.registry, form.submitOf(opened.api), { suspendOnWaiting: true }))
  return opened
})

describe("Save, through the people endpoint", () => {
  it.effect.each([PeopleWritePath.cases.Stored.make({}), PeopleWritePath.cases.Model.make({})])(
    "uses the site POST and shows the Add 202 notice for either writer",
    Effect.fnUntraced(function* (
      writer: PeopleWritePath
    ): Effect.fn.Return<void, PressFailure | S.SchemaError, Scope.Scope> {
      toastStub.info.mockClear()
      const behind = ListBehind.make({
        person: sam,
        reason: Sentence.make("Sam Okafor was added. The list will show the change in a moment.")
      })
      const body = yield* ListBehind.JsonValue.encodeEffect(behind)
      const opened = yield* answeringAs(writer)(Effect.succeed(Response.json(body, { status: 202 })))
      yield* AtomRegistry.mount(opened.registry, peoplePage)
      opened.api.setFieldValue("email", "sam@example.test")
      yield* saved(opened)
      expect(A.filter(opened.routes, Str.startsWith("POST "))).toEqual(["POST /api/v1/people"])
      expect(toastStub.info).toHaveBeenCalledExactlyOnceWith(behind.reason)
      expect(opened.registry.get(addOpen)).toBe(false)
    })
  )

  it.effect(
    "marks a bad email on Save and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const { api, sent, focused } = yield* opened(Result.succeed(sam))
      api.setFieldValue("email", "dana")
      yield* submitForm(() => api.handleSubmit())
      expect(api.getFieldMeta("email")?.errors).toMatchObject([{ message: emailRefused }])
      expect(sent).toEqual([])
      // decision: 2026-11-29-where-focus-goes-when-a-form-refuses-a-save
      expect(focused).toEqual(["email"])
    })
  )

  it.effect(
    "puts the endpoint's answer that nobody signed up with the email on the email box, the dialog open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const problem = AddPersonProblem.make({
        kind: "NoAccount",
        problem: Redacted.make("Nobody has signed up with nobody@example.test yet."),
        todo: "Ask them to create an account, then add them here."
      })
      const nobody = yield* opened(Result.fail(problem))
      nobody.api.setFieldValue("email", " Nobody@Example.test")
      const { api, registry, sent, focused } = yield* saved(nobody)
      expect(sent).toHaveLength(1)
      assertSome(
        O.flatten(A.head(sent)),
        AddPerson.make({
          email: Result.getOrThrow(AccountEmail.decodeResult("nobody@example.test")),
          role: "editor"
        })
      )
      expect(api.getFieldMeta("email")?.errors).toEqual([`${Redacted.value(problem.problem)} ${problem.todo}`])
      expect(focused).toEqual(["email"])
      expect(registry.get(addOpen)).toBe(true)
      api.setFieldValue("email", "sam@example.test")
      expect(api.getFieldMeta("email")?.errors).toEqual([])
    })
  )

  it.effect(
    "says a failure on our side of the form with the reference the server answered, the dialog open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Scope.Scope> {
      const failing = yield* answering(
        Effect.succeed(new Response(null, { status: 500, headers: R.singleton(referenceHeader, served) }))
      )
      failing.api.setFieldValue("email", "sam@example.test")
      const { api, registry } = yield* saved(failing)
      expect(api.state.errors).toContainEqual(
        FormSentence.make({ sentence: ourSideSentence, reference: O.some(served) })
      )
      expect(api.getFieldMeta("email")?.errors).toEqual([])
      expect(registry.get(addOpen)).toBe(true)
    })
  )

  it.effect(
    "waits for the add, shows the returned person, and refreshes People and Activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure | S.SchemaError, Scope.Scope> {
      success.mockClear()
      const response = yield* Deferred.make<Response>()
      const { api, registry, sent, routes, addArrived, readsRefreshed } = yield* response.pipe(
        Deferred.await,
        answering
      )
      yield* AtomRegistry.mount(registry, people)
      yield* AtomRegistry.mount(registry, auditEvents)
      yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true }).pipe(Effect.orDie)
      api.setFieldValue("email", "  Sam@Example.test ")
      yield* submitForm(() => api.handleSubmit())
      yield* Deferred.await(addArrived)
      expect(registry.get(form.submitOf(api)).waiting).toBe(true)
      expect(routes).toContain("POST /api/v1/people")
      expect(sent).toHaveLength(1)
      assertSome(
        O.flatten(A.head(sent)),
        AddPerson.make({ email: Result.getOrThrow(AccountEmail.decodeResult("sam@example.test")), role: "editor" })
      )
      expect(registry.get(addOpen)).toBe(true)
      expect(success).not.toHaveBeenCalled()
      const list = yield* AtomRegistry.getResult(registry, people).pipe(Effect.orDie)
      expect(list).toEqual([])
      const body = yield* S.encodeEffect(S.toCodecJson(AddPersonOutcome))(Result.succeed(sam))
      yield* Deferred.succeed(response, Response.json(body))
      yield* AtomRegistry.getResult(registry, form.submitOf(api), { suspendOnWaiting: true }).pipe(Effect.orDie)
      expect(registry.get(form.submitOf(api)).waiting).toBe(false)
      expect(success.mock.calls).toEqual([["Sam Okafor added as viewer"]])
      expect(registry.get(addOpen)).toBe(false)
      expect(api.state.errors).toEqual([])
      yield* Deferred.await(readsRefreshed)
      const peopleAfter = yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
      const activityAfter = yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true }).pipe(
        Effect.orDie
      )
      expect(peopleAfter).toEqual([sam])
      expect(activityAfter).toEqual([addedSam])
      expect(A.filter(routes, (route) => route === "GET /api/v1/people")).toHaveLength(2)
      expect(A.filter(routes, (route) => route === "AuditTrail")).toHaveLength(2)
    })
  )
})
