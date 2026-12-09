import { RegistryContext } from "@effect/atom-react"
import { assert, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin } from "@inventory/access-contract/People/People.rejection"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { submitForm } from "@inventory/access-web/Access/AccessForms.runtime"
import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { drawnFormOf, readerAddPersonForm } from "@inventory/access-web/People/AddPerson.atoms"
import { addOpen, changeRole, people, peopleRows, remove, setRole } from "@inventory/access-web/People/People.atoms"
import { PeoplePage } from "@inventory/access-web/People/PeoplePage.screen"
import type { PersonRow } from "@inventory/access-web/People/values/PersonRow.value"
import { actor as signedIn } from "@inventory/access-web/Session/Session.atoms"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName, Sentence } from "@inventory/kernel/Text"
import type { ListTable } from "@inventory/ui/ListTable.component"
import * as Dialogs from "@inventory/ui/components/dialog"
import { Select } from "@inventory/ui/components/select"

import { accessRegistry, mount } from "../Fixtures.ts"

// A refusal is toasted by the client's `Toast.browser.ts`, which reaches ui-sdk's toast itself; the Add dialog's own
// toast comes through the kit. Both get the same stub, whose `error` this test reads.
const toast = vi.hoisted(() => vi.fn(() => "1"))
const toastStub = vi.hoisted(() =>
  Object.assign(
    vi.fn(() => "1"),
    {
      success: vi.fn(() => "1"),
      info: vi.fn(() => "1"),
      warning: vi.fn(() => "1"),
      error: toast,
      loading: vi.fn(() => "1"),
      promise: vi.fn(() => "1"),
      update: vi.fn(() => true),
      dismiss: vi.fn()
    }
  )
)
vi.mock("@inventory/ui/components/toast", () => ({ toast: toastStub, Toaster: () => null }))
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastStub }))
const table = vi.hoisted(() => vi.fn<(props: Parameters<typeof ListTable<PersonRow>>[0]) => null>(() => null))
vi.mock("@inventory/ui/ListTable.component", () => ({ ListTable: table }))
vi.mock("@inventory/ui/TableSkeleton.component", () => ({ TableSkeleton: () => null }))
vi.mock("@inventory/access-web/Session/Session.atoms", () => ({ actor: Atom.make<O.Option<Member>>(O.none()) }))
// The page header's grey line reads how much room the page has (`isNarrow`), from the window and the sidebar's cookie:
// a desk's 1440 pixels here.
vi.hoisted(() => {
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})

const dana = Person.make({
  memberId: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  email: AccountEmail.decodeOption("dana@example.test"),
  role: "admin",
  joinedAt: O.none()
})
const sam = Person.make({
  memberId: MemberId.make("mem_sam"),
  name: "Sam Okafor",
  email: AccountEmail.decodeOption("sam@example.test"),
  role: "viewer",
  joinedAt: O.none()
})
const reconciledSam = Person.make(Struct.assign(sam, { name: "Samuel Okafor" }))
const danaAsEditor = Person.make(Struct.assign(dana, { role: "editor" } as const))
const admin = Member.make({
  id: dana.memberId,
  name: DisplayName.make(dana.name),
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: DisplayName.make("Prairie Tools")
})

const drawPeople = (registry: AtomRegistry.AtomRegistry) =>
  ReactDOMServer.renderToStaticMarkup(
    React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(PeoplePage))
  )

/** The words an element holds, read through its children without drawing a component (a closed dialog draws none). */
const textOf = (node: unknown): string =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : A.isArray(node)
      ? A.join(A.map(node, textOf), "")
      : React.isValidElement<{ readonly children?: unknown }>(node)
        ? textOf(node.props.children)
        : ""

const lastAdmin = LastAdmin.make({ reason: Sentence.make("This organization must have an admin.") })

const cases = [
  { operation: "role", outcome: "refusal" },
  { operation: "role", outcome: "success" },
  { operation: "removal", outcome: "refusal" },
  { operation: "removal", outcome: "success" }
] as const

it.effect.each(cases)(
  "shows a pending $operation for the selected member and reconciles a $outcome",
  Effect.fnUntraced(function* ({
    operation,
    outcome
  }: (typeof cases)[number]): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    toast.mockClear()
    const write = yield* Deferred.make<Response>()
    const arrived = yield* Deferred.make<{
      readonly route: string
      readonly payload: O.Option<ChangeRole>
      readonly keptAlive: boolean
    }>()
    const refreshedActivity = yield* Deferred.make<void>()
    const activity = { count: 0 }
    const reads = { people: 0 }
    const stored = { list: [dana, sam] }
    const network = HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest,
        url: URL
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        if (request.method === "GET" && url.pathname === "/api/v1/people") {
          reads.people += 1
          const json = yield* Person.Collection.JsonValue.encodeEffect(stored.list).pipe(Effect.orDie)
          return HttpClientResponse.fromWeb(request, Response.json(json))
        }
        if (request.method === "GET" && url.pathname === "/api/v1/activity") {
          activity.count += 1
          if (activity.count === 2) yield* Deferred.succeed(refreshedActivity, undefined)
          return HttpClientResponse.fromWeb(request, Response.json([]))
        }
        const payload =
          request.body instanceof HttpBody.Uint8Array
            ? ChangeRole.FromJson.decodeOption(new TextDecoder().decode(request.body.body))
            : O.none()
        // Whether it went as the browser keeps it when the page is left (`keepalive`).
        const init = yield* Effect.serviceOption(FetchHttpClient.RequestInit)
        const keptAlive = O.exists(init, (given) => given.keepalive === true)
        yield* Deferred.succeed(arrived, { route: `${request.method} ${url.pathname}`, payload, keptAlive })
        const response = yield* Deferred.await(write)
        return HttpClientResponse.fromWeb(request, response)
      })
    )
    const registry = yield* accessRegistry({ network, initialValues: [] })
    yield* AtomRegistry.mount(registry, setRole)
    yield* AtomRegistry.mount(registry, remove)
    yield* AtomRegistry.mount(registry, peopleRows)
    yield* AtomRegistry.mount(registry, auditEvents)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(activity.count).toBe(1)
    expect(reads.people).toBe(1)

    if (operation === "role") changeRole(registry)(dana, "editor")
    else registry.set(remove, dana)
    const sent = yield* Deferred.await(arrived)
    // A change pressed just before the page is left still reaches the server.
    expect(sent.keptAlive).toBe(true)
    const shown = registry.get(peopleRows)
    if (operation === "role") {
      expect(sent.route).toBe("POST /api/v1/people/mem_dana/role")
      assertSome(sent.payload, ChangeRole.make({ role: "editor" }))
      expect(shown).toEqual([
        { person: danaAsEditor, saving: true },
        { person: sam, saving: false }
      ])
    } else {
      expect(sent.route).toBe("DELETE /api/v1/people/mem_dana")
      assertNone(sent.payload)
      expect(shown).toEqual([{ person: sam, saving: false }])
    }

    if (outcome === "refusal") {
      const problem = yield* LastAdmin.JsonValue.encodeEffect(lastAdmin)
      yield* Deferred.succeed(write, Response.json(problem, { status: 409 }))
    } else if (operation === "role") {
      stored.list = [danaAsEditor, reconciledSam]
      const json = yield* Person.JsonValue.encodeEffect(danaAsEditor)
      yield* Deferred.succeed(write, Response.json(json))
    } else {
      stored.list = [reconciledSam]
      yield* Deferred.succeed(write, new Response(null, { status: 204 }))
    }

    const result = yield* operation === "role"
      ? AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }).pipe(Effect.asVoid, Effect.result)
      : AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true }).pipe(Effect.asVoid, Effect.result)
    if (outcome === "refusal") {
      assertFailure(result, lastAdmin)
      expect(registry.get(peopleRows)).toEqual([
        { person: dana, saving: false },
        { person: sam, saving: false }
      ])
      expect(toast).toHaveBeenCalledExactlyOnceWith(
        expect.any(String),
        expect.objectContaining({
          description:
            operation === "role"
              ? "Dana Whitfield's role was not changed. This organization must have an admin."
              : "Dana Whitfield was not removed. This organization must have an admin."
        })
      )
    } else {
      assertSuccess(result, undefined)
      yield* Deferred.await(refreshedActivity)
      expect(activity.count).toBe(2)
      expect(reads.people).toBe(2)
      yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
      expect(registry.get(peopleRows)).toEqual(A.map(stored.list, (person) => ({ person, saving: false })))
      expect(toast).not.toHaveBeenCalled()
    }
  })
)

it.effect.each([
  { role: "editor", canEdit: false },
  { role: "admin", canEdit: true }
] as const)(
  "gates Add, Remove and editable roles for a $role",
  Effect.fnUntraced(function* ({
    role,
    canEdit
  }: {
    readonly role: Role
    readonly canEdit: boolean
  }): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    table.mockClear()
    const actor = Member.make(Struct.assign(admin, { role }))
    const withoutEmail = Person.make(
      Struct.assign(sam, { memberId: MemberId.make("mem_lee"), name: "Lee", email: O.none() })
    )
    const body = yield* Person.Collection.JsonValue.encodeEffect([sam, dana, withoutEmail])
    const arrived = yield* Deferred.make<string>()
    const answer = yield* Deferred.make<Response>()
    const network = HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest,
        url: URL
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        if (request.method === "GET" && url.pathname !== "/api/v1/people") {
          return HttpClientResponse.fromWeb(request, Response.json([]))
        }
        if (request.method === "GET") return HttpClientResponse.fromWeb(request, Response.json(body))
        yield* Deferred.succeed(arrived, url.pathname)
        const response = yield* Deferred.await(answer)
        return HttpClientResponse.fromWeb(request, response)
      })
    )
    const registry = yield* accessRegistry({ network, initialValues: [[signedIn, O.some(actor)]] })
    yield* AtomRegistry.mount(registry, setRole)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const page = drawPeople(registry)
    const listed = table.mock.lastCall
    assertDefined(listed)
    const columns = registry.get(listed[0].columns)
    const roleColumn = A.findFirst(columns, ({ id }) => id === "role")
    assert(O.isSome(roleColumn), "Role column is present")
    const { cell: roleCell } = roleColumn.value
    assert(O.isSome(roleCell), "Role column has a cell")
    const rows = registry.get(listed[0].rows)
    const samRow = A.findFirst(rows, ({ person }) => person.memberId === sam.memberId)
    const emailLessRow = A.findFirst(rows, ({ person }) => person.memberId === withoutEmail.memberId)
    assert(O.isSome(samRow), "Sam is listed")
    assert(O.isSome(emailLessRow), "The person without an email is listed")
    expect(roleCell.value(emailLessRow.value)).toBe("Viewer")
    // The name and email cells, drawn for anyone: the signed-in person's own row says so, and no email says Not set.
    const cellOf = (id: string) => {
      const column = A.findFirst(columns, (entry) => entry.id === id)
      assert(O.isSome(column), `The ${id} column is present`)
      assert(O.isSome(column.value.cell), `The ${id} column has a cell`)
      return column.value.cell.value
    }
    const danaRow = A.findFirst(rows, ({ person }) => person.memberId === dana.memberId)
    assert(O.isSome(danaRow), "Dana is listed")
    expect(ReactDOMServer.renderToStaticMarkup(cellOf("name")(danaRow.value))).toContain("Dana Whitfield <span")
    expect(ReactDOMServer.renderToStaticMarkup(cellOf("name")(danaRow.value))).toContain("(you)")
    expect(cellOf("name")(samRow.value)).toBe("Sam Okafor")
    expect(ReactDOMServer.renderToStaticMarkup(cellOf("email")(emailLessRow.value))).toContain("Not set")
    expect(cellOf("email")(samRow.value)).toBe("sam@example.test")
    expect(ReactDOMServer.renderToStaticMarkup(cellOf("joined")(samRow.value))).toContain("Not set")
    const samRole = roleCell.value(samRow.value)
    const removeColumn = A.findFirst(columns, ({ id }) => id === "actions")
    if (canEdit) {
      expect(page).toContain("Add a person")
      assert(React.isValidElement<React.ComponentProps<typeof Select<Role>>>(samRole), "Sam has a role selector")
      expect(samRole.type).toBe(Select)
      expect(samRole.props).toMatchObject({ disabled: false, value: "viewer" })
      // The trigger is named for the person; a closed list draws no choice, so they are read from the select's items.
      expect(ReactDOMServer.renderToStaticMarkup(samRole)).toContain('aria-label="Role of Sam Okafor"')
      // Each choice says the role's label and what the role may do.
      expect(samRole.props.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ value: "viewer", label: expect.stringContaining("Viewer: can look") }),
          expect.objectContaining({ value: "editor", label: expect.stringContaining("Editor: can import") }),
          expect.objectContaining({ value: "admin", label: expect.stringContaining("Admin: can manage people") })
        ])
      )
      assert(O.isSome(removeColumn), "Remove column is present")
      const { cell: removeCell } = removeColumn.value
      assert(O.isSome(removeCell), "Remove column has a cell")
      const removeButton = ReactDOMServer.renderToStaticMarkup(removeCell.value(samRow.value))
      expect(removeButton).toContain("Remove")
      // The question it asks, read from what it draws once opened: it names the organization the person leaves.
      expect(textOf(removeCell.value(samRow.value))).toContain(
        "They lose access to Prairie Tools at once. Their account and what they imported stay."
      )

      const change = samRole.props.onValueChange
      assertDefined(change)
      Reflect.apply(change, undefined, ["editor"])
      expect(registry.get(setRole).waiting).toBe(true)
      const route = yield* Deferred.await(arrived)
      expect(route).toBe("/api/v1/people/mem_sam/role")
      const selectorFor = (person: Person) => {
        const row = A.findFirst(registry.get(listed[0].rows), (row) => row.person.memberId === person.memberId)
        assert(O.isSome(row), "The member is still listed")
        const selector = roleCell.value(row.value)
        assert(React.isValidElement<React.ComponentProps<typeof Select<Role>>>(selector), "The role is editable")
        return selector.props
      }
      expect(selectorFor(sam)).toMatchObject({ value: "editor", disabled: true })
      expect(selectorFor(dana)).toMatchObject({ value: "admin", disabled: false })

      const refused = yield* LastAdmin.JsonValue.encodeEffect(lastAdmin)
      yield* Deferred.succeed(answer, Response.json(refused, { status: 409 }))
      const result = yield* AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }).pipe(Effect.result)
      assertFailure(result, lastAdmin)
      expect(selectorFor(sam)).toMatchObject({ value: "viewer", disabled: false })
    } else {
      expect(page).not.toContain("Add a person")
      assertNone(removeColumn)
      expect(samRole).toBe("Viewer")
    }
  })
)

it.effect(
  "lets go of a pending add when the dialog closes and reopens with blank fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<ReturnType<typeof submitForm>>, Scope.Scope> {
    // Whether the add went as the browser keeps it when the page is left (`keepalive`).
    const arrived = yield* Deferred.make<boolean>()
    const network = HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        if (request.method === "GET") return HttpClientResponse.fromWeb(request, Response.json([]))
        const init = yield* Effect.serviceOption(FetchHttpClient.RequestInit)
        yield* Deferred.succeed(
          arrived,
          O.exists(init, (given) => given.keepalive === true)
        )
        return yield* Effect.never
      })
    )
    const registry = yield* accessRegistry({ network, initialValues: [[signedIn, O.some(admin)]] })
    yield* AtomRegistry.mount(registry, addOpen)
    const originalDialog = Dialogs.Dialog
    const dialog = vi
      .spyOn(Dialogs, "Dialog")
      .mockImplementation((props) =>
        React.createElement(originalDialog, props, props.open === true ? props.children : null)
      )
    const content = vi
      .spyOn(Dialogs, "DialogContent")
      .mockImplementation(({ children }) => React.createElement(React.Fragment, null, children))
    const addPersonForm = registry.get(readerAddPersonForm)
    const form = vi.spyOn(addPersonForm, "useForm")
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        dialog.mockRestore()
        content.mockRestore()
        form.mockRestore()
      })
    )

    drawPeople(registry)
    const onOpenChange = dialog.mock.lastCall?.[0].onOpenChange
    assertDefined(onOpenChange)
    Reflect.apply(onOpenChange, undefined, [true])
    drawPeople(registry)
    const first = form.mock.results[0]?.value
    assertDefined(first)
    // A page drawn to a string runs no effect, so what the drawn form mounts is mounted here: its own submit, and its
    // name as the form the dialog draws, which closing lets go of.
    yield* AtomRegistry.mount(registry, addPersonForm.submitOf(first))
    yield* AtomRegistry.mount(registry, drawnFormOf(first.formId))
    yield* mount(first.mount)
    first.setFieldValue("email", "sam@example.test")
    first.setFieldValue("role", "viewer")
    yield* submitForm(() => first.handleSubmit())
    const keptAlive = yield* Deferred.await(arrived)
    expect(keptAlive).toBe(true)
    expect(registry.get(addPersonForm.submitOf(first)).waiting).toBe(true)

    const close = dialog.mock.lastCall?.[0].onOpenChange
    assertDefined(close)
    Reflect.apply(close, undefined, [false])
    expect(registry.get(addOpen)).toBe(false)
    expect(registry.get(addPersonForm.submitOf(first)).waiting).toBe(false)
    form.mockClear()
    drawPeople(registry)
    expect(form).not.toHaveBeenCalled()

    const reopen = dialog.mock.lastCall?.[0].onOpenChange
    assertDefined(reopen)
    Reflect.apply(reopen, undefined, [true])
    drawPeople(registry)
    const reopened = form.mock.results[0]?.value
    assertDefined(reopened)
    expect(reopened.state.values).toEqual({ email: "", role: "editor" })
  })
)
