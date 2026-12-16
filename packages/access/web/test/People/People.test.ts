import { RegistryContext } from "@effect/atom-react"
import { assert, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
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

import { readerTags } from "@beep/locale/LocaleTag"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin } from "@inventory/access-contract/People/People.rejection"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import type { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { submitForm } from "@inventory/access-web/Access/AccessForms.runtime"
import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { drawnFormOf, readerAddPersonForm } from "@inventory/access-web/People/AddPerson.atoms"
import { addOpen, changeRole, people, peopleRows, remove, setRole } from "@inventory/access-web/People/People.atoms"
import { removeCellOf, roleCellOf } from "@inventory/access-web/People/PeopleCells.atoms"
import { PeoplePage } from "@inventory/access-web/People/PeoplePage.screen"
import { peopleTableRows } from "@inventory/access-web/People/PeopleTable.atoms"
import { PeopleTableRemoveCell, PeopleTableRoleCell } from "@inventory/access-web/People/PeopleTable.component"
import { actor as signedIn } from "@inventory/access-web/Session/Session.atoms"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import type { HeldTableProps } from "@inventory/data-table/HeldTable.component"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName, Sentence } from "@inventory/kernel/Text"
import * as Dialogs from "@inventory/ui/components/dialog"
import { Select } from "@inventory/ui/components/select"

import { accessRegistry, mount } from "../Fixtures.ts"

// A refusal is toasted by the client's `Toast.browser.ts`, which reaches ui-sdk's toast itself; the Add dialog's own
// toast comes through the kit. Both get the same stub, whose `error` and `info` this test reads.
const toast = vi.hoisted(() => vi.fn(() => "1"))
const info = vi.hoisted(() => vi.fn(() => "1"))
const toastStub = vi.hoisted(() =>
  Object.assign(
    vi.fn(() => "1"),
    {
      success: vi.fn(() => "1"),
      info,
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
const table = vi.hoisted(() => vi.fn<(props: HeldTableProps<PeopleRow>) => null>(() => null))
vi.mock("@inventory/data-table/HeldTable.component", () => ({ HeldTable: table }))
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
  userId: UserId.makeOption("usr_dana"),
  name: "Dana Whitfield",
  email: AccountEmail.decodeOption("dana@example.test"),
  role: "admin",
  joinedAt: O.none()
})
const sam = Person.make({
  memberId: MemberId.make("mem_sam"),
  userId: UserId.makeOption("usr_sam"),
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

/** What the server received for a change: its route, its role payload, and whether it was sent `keepalive`. */
type Sent = { readonly route: string; readonly payload: O.Option<ChangeRole>; readonly keptAlive: boolean }

/** The server's refusal of either change: the organization would lose its last admin. */
const refusedWrite = Effect.map(LastAdmin.JsonValue.encodeEffect(lastAdmin), (problem) =>
  Response.json(problem, { status: 409 })
)

/** A change the server recorded before its list showed it: 202, the member as recorded, and the decided sentence. */
const listBehindAnswer = (behind: ListBehind) =>
  ListBehind.JsonValue.encodeEffect(behind).pipe(Effect.map((json) => Response.json(json, { status: 202 })))

/**
 * Each change's press, what it sends and shows while it waits, the people stored after it and the server's success,
 * how it settles, and what a refusal says.
 */
const byOperation = {
  role: {
    press: (registry: AtomRegistry.AtomRegistry) => changeRole(registry)(dana, "editor"),
    expectPending: ({ sent, shown }: { readonly sent: Sent; readonly shown: unknown }) => {
      expect(sent.route).toBe("POST /api/v1/people/mem_dana/role")
      assertSome(sent.payload, ChangeRole.make({ role: "editor" }))
      expect(shown).toEqual([
        { person: danaAsEditor, saving: true },
        { person: sam, saving: false }
      ])
    },
    reconciled: [danaAsEditor, reconciledSam],
    succeeded: Effect.map(Person.JsonValue.encodeEffect(danaAsEditor), (json) => Response.json(json)),
    settled: (registry: AtomRegistry.AtomRegistry) =>
      AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }).pipe(Effect.asVoid, Effect.result),
    refused: "Dana Whitfield's role was not changed. This organization must have an admin.",
    behind: ListBehind.make({
      person: danaAsEditor,
      reason: Sentence.make("Dana Whitfield was made an editor. The list will show the change in a moment.")
    })
  },
  removal: {
    press: (registry: AtomRegistry.AtomRegistry) => registry.set(remove, dana),
    expectPending: ({ sent, shown }: { readonly sent: Sent; readonly shown: unknown }) => {
      expect(sent.route).toBe("DELETE /api/v1/people/mem_dana")
      assertNone(sent.payload)
      expect(shown).toEqual([{ person: sam, saving: false }])
    },
    reconciled: [reconciledSam],
    succeeded: Effect.sync(() => new Response(null, { status: 204 })),
    settled: (registry: AtomRegistry.AtomRegistry) =>
      AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true }).pipe(Effect.asVoid, Effect.result),
    refused: "Dana Whitfield was not removed. This organization must have an admin.",
    behind: ListBehind.make({
      person: dana,
      reason: Sentence.make("Dana Whitfield was removed. The list will show the change in a moment.")
    })
  }
}

const cases = [
  { operation: "role", outcome: "refusal" },
  { operation: "role", outcome: "success" },
  { operation: "role", outcome: "listBehind" },
  { operation: "removal", outcome: "refusal" },
  { operation: "removal", outcome: "success" },
  { operation: "removal", outcome: "listBehind" }
] as const

it.effect.each(cases)(
  "shows a pending $operation for the selected member and reconciles a $outcome",
  Effect.fnUntraced(function* ({
    operation,
    outcome
  }: (typeof cases)[number]): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    toast.mockClear()
    info.mockClear()
    const write = yield* Deferred.make<Response>()
    const arrived = yield* Deferred.make<Sent>()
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

    const handling = byOperation[operation]
    handling.press(registry)
    const sent = yield* Deferred.await(arrived)
    // A change pressed just before the page is left still reaches the server.
    expect(sent.keptAlive).toBe(true)
    handling.expectPending({ sent, shown: registry.get(peopleRows) })
    if (outcome === "success") stored.list = handling.reconciled
    const answers = {
      refusal: refusedWrite,
      success: handling.succeeded,
      listBehind: listBehindAnswer(handling.behind)
    }
    const response = yield* answers[outcome]
    yield* Deferred.succeed(write, response)
    const result = yield* handling.settled(registry)
    if (outcome === "refusal") {
      assertFailure(result, lastAdmin)
      expect(registry.get(peopleRows)).toEqual([
        { person: dana, saving: false },
        { person: sam, saving: false }
      ])
      expect(toast).toHaveBeenCalledExactlyOnceWith(
        expect.any(String),
        expect.objectContaining({
          description: handling.refused
        })
      )
    } else {
      assertSuccess(result, undefined)
      yield* Deferred.await(refreshedActivity)
      expect(activity.count).toBe(2)
      expect(reads.people).toBe(2)
      yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
      expect(registry.get(peopleRows)).toEqual(A.map(stored.list, (person) => ({ person, saving: false })))
      // A change recorded before the list showed it is news, never a failure: no failure title, the decided sentence.
      expect(toast).not.toHaveBeenCalled()
      if (outcome === "listBehind") expect(info).toHaveBeenCalledExactlyOnceWith(handling.behind.reason)
      else expect(info).not.toHaveBeenCalled()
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
      Struct.assign(sam, { memberId: MemberId.make("mem_lee"), userId: O.none(), name: "Lee", email: O.none() })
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
    const binding = listed[0].binding
    // Each cell as the table draws it, at a moment, in English, inside the page's registry.
    const reading = readerSettings(DateTime.makeUnsafe("2026-01-05T10:00:00.000Z"), readerTags.english)
    const drawn = (node: React.ReactNode) =>
      ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext.Provider, { value: registry }, node))
    const rows = registry.get(peopleTableRows)
    const rowOf = (person: Person) => {
      const row = A.findFirst(rows, ({ memberId }) => memberId === person.memberId)
      assert(O.isSome(row), `${person.name} is listed`)
      return row.value
    }
    const cellOf = (at: { readonly id: string; readonly row: PeopleRow }) => {
      const column = A.findFirst(binding.columns, ({ property }) => property.name === at.id)
      assert(O.isSome(column), `The ${at.id} column is present`)
      return column.value.draw(at.row, reading)
    }
    const shownOf = (at: { readonly id: string; readonly row: PeopleRow }) => {
      const cell = cellOf(at)
      assert(Drawn.$is("Shown")(cell), `The ${at.id} cell shows its value`)
      return drawn(cell.element)
    }
    const displayOf = (id: string) => A.findFirst(binding.display, (display) => display.id === id)
    expect(shownOf({ id: "role", row: rowOf(withoutEmail) })).toBe("Viewer")
    // The name and email cells, drawn for anyone: the signed-in person's own row says so, and no email is blank.
    expect(shownOf({ id: "name", row: rowOf(dana) })).toContain("Dana Whitfield <span")
    expect(shownOf({ id: "name", row: rowOf(dana) })).toContain("(you)")
    expect(shownOf({ id: "name", row: rowOf(sam) })).toBe("Sam Okafor")
    assert(Drawn.$is("Blank")(cellOf({ id: "email", row: rowOf(withoutEmail) })), "No email is blank")
    expect(shownOf({ id: "email", row: rowOf(sam) })).toContain(">sam@example.test<")
    // No joining time is a blank cell, which the table draws as Not set.
    assert(Drawn.$is("Blank")(cellOf({ id: "joined", row: rowOf(sam) })), "No joining time is blank")
    const removeColumn = displayOf("actions")
    if (canEdit) {
      expect(page).toContain("Add a person")
      // The role cell the table draws is a select; its props are what the cell is given.
      expect(shownOf({ id: "role", row: rowOf(sam) })).toContain('aria-label="Role of Sam Okafor"')
      const roleOf = (person: Person) => {
        const props = registry.get(roleCellOf(person.memberId))
        assert(O.isSome(props), "The member is still listed")
        const selector = PeopleTableRoleCell(props.value)
        assert(React.isValidElement<React.ComponentProps<typeof Select<Role>>>(selector), "The role is editable")
        expect(selector.type).toBe(Select)
        return selector
      }
      const samRole = roleOf(sam)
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
      expect(drawn(removeColumn.value.cell(rowOf(sam)))).toContain("Remove")
      // The question it asks, read from what it draws once opened: it names the organization the person leaves.
      const removeProps = registry.get(removeCellOf(sam.memberId))
      assert(O.isSome(removeProps), "Sam can be removed")
      expect(textOf(PeopleTableRemoveCell(removeProps.value))).toContain(
        "They lose access to Prairie Tools at once. Their account and what they imported stay."
      )

      const change = samRole.props.onValueChange
      assertDefined(change)
      Reflect.apply(change, undefined, ["editor"])
      expect(registry.get(setRole).waiting).toBe(true)
      const route = yield* Deferred.await(arrived)
      expect(route).toBe("/api/v1/people/mem_sam/role")
      expect(roleOf(sam).props).toMatchObject({ value: "editor", disabled: true })
      expect(roleOf(dana).props).toMatchObject({ value: "admin", disabled: false })

      const refused = yield* LastAdmin.JsonValue.encodeEffect(lastAdmin)
      yield* Deferred.succeed(answer, Response.json(refused, { status: 409 }))
      const result = yield* AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }).pipe(Effect.result)
      assertFailure(result, lastAdmin)
      expect(roleOf(sam).props).toMatchObject({ value: "viewer", disabled: false })
    } else {
      expect(page).not.toContain("Add a person")
      assertNone(removeColumn)
      expect(shownOf({ id: "role", row: rowOf(sam) })).toBe("Viewer")
      expect(shownOf({ id: "role", row: rowOf(sam) })).not.toContain("<select")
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
