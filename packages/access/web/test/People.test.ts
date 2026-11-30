import { RegistryContext } from "@effect/atom-react"
import { assert, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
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
import { auditEvents } from "@inventory/access-web/AuditEvents"
import { PeoplePage } from "@inventory/access-web/People"
import { actor as signedIn } from "@inventory/access-web/Session"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName, Sentence } from "@inventory/kernel/Text"
import type { ListTable } from "@inventory/ui/ListTable"

import type { PersonRow } from "../src/internal/People.atoms.ts"
import { changeRole, people, peopleRows, remove, setRole } from "../src/internal/People.atoms.ts"
import { accessRegistry } from "./Fixtures.ts"

const toast = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { error: toast } }))
const table = vi.hoisted(() => vi.fn<(props: Parameters<typeof ListTable<PersonRow>>[0]) => null>(() => null))
vi.mock("@inventory/ui/ListTable", () => ({ ListTable: table }))
vi.mock("@inventory/ui/Skeletons", () => ({ TableSkeleton: () => null }))
vi.mock("@inventory/access-web/Session", () => ({ actor: Atom.make<O.Option<Member>>(O.none()) }))

const dana = Person.make({
  memberId: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  email: O.some(AccountEmail.make("dana@example.test")),
  role: "admin",
  joinedAt: O.none()
})
const sam = Person.make({
  memberId: MemberId.make("mem_sam"),
  name: "Sam Okafor",
  email: O.some(AccountEmail.make("sam@example.test")),
  role: "viewer",
  joinedAt: O.none()
})
const reconciledSam = Person.make({ ...sam, name: "Samuel Okafor" })
const danaAsEditor = Person.make({ ...dana, role: "editor" })

const lastAdmin = LastAdmin.make({ reason: Sentence.make("This organization must have an admin.") })
const encodeList = S.encodeEffect(S.toCodecJson(S.Array(Person)))
const encodePerson = S.encodeEffect(S.toCodecJson(Person))
const encodeRefusal = S.encodeEffect(S.toCodecJson(LastAdmin))
const readChange = S.decodeOption(S.fromJsonString(ChangeRole))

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
    const arrived = yield* Deferred.make<{ readonly route: string; readonly payload: O.Option<ChangeRole> }>()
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
          const json = yield* encodeList(stored.list).pipe(Effect.orDie)
          return HttpClientResponse.fromWeb(request, Response.json(json))
        }
        if (request.method === "GET" && url.pathname === "/api/v1/activity") {
          activity.count += 1
          if (activity.count === 2) yield* Deferred.succeed(refreshedActivity, undefined)
          return HttpClientResponse.fromWeb(request, Response.json([]))
        }
        const payload =
          request.body instanceof HttpBody.Uint8Array
            ? readChange(new TextDecoder().decode(request.body.body))
            : O.none()
        yield* Deferred.succeed(arrived, { route: `${request.method} ${url.pathname}`, payload })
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
      const problem = yield* encodeRefusal(lastAdmin)
      yield* Deferred.succeed(write, Response.json(problem, { status: 409 }))
    } else if (operation === "role") {
      stored.list = [danaAsEditor, reconciledSam]
      const json = yield* encodePerson(danaAsEditor)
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
    const actor = Member.make({
      id: dana.memberId,
      name: DisplayName.make(dana.name),
      role,
      organizationId: OrganizationId.make("org_prairie"),
      organizationName: DisplayName.make("Prairie Tools")
    })
    const withoutEmail = Person.make({ ...sam, memberId: MemberId.make("mem_lee"), name: "Lee", email: O.none() })
    const body = yield* encodeList([sam, withoutEmail])
    const network = HttpClient.make((request) =>
      Effect.sync(() => HttpClientResponse.fromWeb(request, Response.json(body)))
    )
    const registry = yield* accessRegistry({ network, initialValues: [[signedIn, O.some(actor)]] })
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const page = ReactDOMServer.renderToStaticMarkup(
      React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(PeoplePage))
    )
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
    const samRole = roleCell.value(samRow.value)
    const removeColumn = A.findFirst(columns, ({ id }) => id === "actions")
    if (canEdit) {
      expect(page).toContain("Add a person")
      expect(samRole).toMatchObject({ props: { "aria-label": "Role of Sam Okafor" } })
      assert(O.isSome(removeColumn), "Remove column is present")
      const { cell: removeCell } = removeColumn.value
      assert(O.isSome(removeCell), "Remove column has a cell")
      const removeButton = ReactDOMServer.renderToStaticMarkup(removeCell.value(samRow.value))
      expect(removeButton).toContain("Remove")
    } else {
      expect(page).not.toContain("Add a person")
      assertNone(removeColumn)
      expect(samRole).toBe("Viewer")
    }
  })
)
