import { RegistryContext } from "@effect/atom-react"
import { assert, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"

import * as Domain from "@alchemy.run/domain"
import * as Query from "@alchemy.run/domain/Query"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { PeopleWritePath } from "@inventory/access-contract/People/PeopleWritePath.read"
import { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import type { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Access, AccessHandlers } from "@inventory/access-domain/Access.model"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import { Session } from "@inventory/access-domain/Actor/Session.middleware"
import { personNotFoundSentence } from "@inventory/access-domain/People/LastAdmin.rules"
import { sayMemberActRefusal } from "@inventory/access-domain/People/MemberAct.rules"
import * as Membership from "@inventory/access-domain/People/Membership.rejection"
import { submitForm } from "@inventory/access-web/Access/AccessForms.runtime"
import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { drawnFormOf, readerAddPersonForm } from "@inventory/access-web/People/AddPerson.atoms"
import { definedRoles, deleteNamedTeam, renameNamedTeam, teamEditorOf } from "@inventory/access-web/People/Groups.atoms"
import {
  confirmDirectoryChange,
  directoryChanges,
  dismissDirectoryChange
} from "@inventory/access-web/People/HeldDirectoryChanges.atoms"
import {
  addOpen,
  changeRole,
  people,
  peoplePage,
  peopleRows,
  refreshAfterAdd,
  remove,
  setRole
} from "@inventory/access-web/People/People.atoms"
import { removeCellOf, roleCellOf } from "@inventory/access-web/People/PeopleCells.atoms"
import { PeoplePage } from "@inventory/access-web/People/PeoplePage.screen"
import { peopleTableRows } from "@inventory/access-web/People/PeopleTable.atoms"
import { PeopleTableRemoveCell, PeopleTableRoleCell } from "@inventory/access-web/People/PeopleTable.component"
import * as TeamEditorState from "@inventory/access-web/People/TeamEditor.state"
import { actor as signedIn } from "@inventory/access-web/Session/Session.atoms"
import { provideMember } from "@inventory/client/Member.runtime"
import { sayError } from "@inventory/client/SayError.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import type { HeldTableProps } from "@inventory/data-table/HeldTable.component"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName, Sentence } from "@inventory/kernel/Text"
import * as Dialogs from "@inventory/ui/components/dialog"
import { Select } from "@inventory/ui/components/select"

import { isOnlyAdmin } from "../../src/People/People.rules.ts"
import { accessRegistry, auditModel, mount } from "../Fixtures.ts"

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
const danaAsEditor = Person.make(Struct.assign(dana, { role: "editor" as const }))
const samAsAdmin = Person.make(Struct.assign(sam, { role: "admin" as const }))
const admin = Member.make({
  id: dana.memberId,
  name: DisplayName.make(dana.name),
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: DisplayName.make("Prairie Tools")
})

type ModelClient = typeof AccessMemberApi.Client.Service
type RosterFailure = Atom.Failure<typeof people>
type RoleFailure = Atom.Failure<typeof setRole>
type RemovalFailure = Atom.Failure<typeof remove>

const receipt = {
  stream: "Member/org_prairie/mem_sam",
  version: 2,
  commits: [{ stream: "Member/org_prairie/mem_sam", version: 2, sig: "signed" }],
  reply: undefined
}

const acceptWrite: ModelClient["ChangeRole"] & ModelClient["RemoveMember"] = () => Effect.succeed(receipt)
const listPeople: ModelClient["People"] = () => Effect.succeed([dana, sam])
const adminActor = Actor.make({
  organizationId: admin.organizationId,
  memberId: admin.id,
  role: admin.role,
  operator: "None",
  agent: O.none()
})
const emptyAuditTrail: ModelClient["AuditTrail"] = () => Effect.succeed([])

it.effect(
  "selects Access RPC and stored HTTP in two page registries sharing the same in-process Access host",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | RosterFailure | RemovalFailure, Scope.Scope> {
    const requests: Array<string> = []
    const answered = yield* Person.Collection.JsonValue.encodeEffect([sam])
    const hosted = Access.layer(AccessHandlers).pipe(
      Layer.provide(AccessModelStoresMemory),
      Layer.provide(Domain.InMemory),
      Layer.merge(Layer.succeed(Session, (effect) => Effect.provideService(effect, CurrentActor, adminActor)))
    )
    const clients = AccessMemberApi.layerClientInProcess.pipe(Layer.provide(hosted))
    const access = yield* Layer.build(clients)
    const server = (writer: PeopleWritePath) =>
      HttpClient.make((request, url) =>
        Effect.sync(() => {
          requests.push(`${request.method} ${url.pathname}`)
          if (request.method === "DELETE")
            return HttpClientResponse.fromWeb(request, new Response(null, { status: 204 }))
          return HttpClientResponse.fromWeb(
            request,
            Response.json(url.pathname === "/api/v1/people/write-path" ? writer : answered)
          )
        })
      )
    const founded = yield* accessRegistry({
      network: server(PeopleWritePath.cases.Model.make({})),
      model: access.pipe(Layer.succeedContext, O.some),
      initialValues: [provideMember(Atom.make<O.Option<Member>>(O.some(admin)))]
    })
    const stored = yield* accessRegistry({
      network: server(PeopleWritePath.cases.Stored.make({})),
      model: access.pipe(Layer.succeedContext, O.some),
      initialValues: [
        provideMember(
          Atom.make<O.Option<Member>>(
            Member.makeOption(
              Struct.assign(admin, {
                id: MemberId.make("mem_other"),
                organizationId: OrganizationId.make("org_other")
              })
            )
          )
        )
      ]
    })
    yield* AtomRegistry.mount(founded, people)
    yield* AtomRegistry.mount(stored, people)
    const found = yield* AtomRegistry.getResult(founded, people, { suspendOnWaiting: true })
    const legacy = yield* AtomRegistry.getResult(stored, people, { suspendOnWaiting: true })
    expect(found).toEqual([])
    expect(legacy).toEqual([sam])
    expect(A.filter(requests, (route) => route === "GET /api/v1/people")).toHaveLength(1)
    changeRole(founded)({ person: sam, role: "editor" })
    const refusal = yield* Effect.result(AtomRegistry.getResult(founded, setRole, { suspendOnWaiting: true }))
    expect(refusal).toMatchObject({ failure: PersonNotFound.make({ reason: personNotFoundSentence }) })
    stored.set(remove, sam)
    yield* AtomRegistry.getResult(stored, remove, { suspendOnWaiting: true })
    expect(A.filter(requests, (route) => !Str.startsWith(route, "GET "))).toEqual(["DELETE /api/v1/people/mem_sam"])
  })
)

// The page's member as most cases have it: the admin, in an atom of the case's own.
const asAdmin = () => Atom.make<O.Option<Member>>(O.some(admin))

const onModel = (fixture: {
  readonly model: ModelClient
  readonly seen: (route: string) => void
  readonly who: Atom.Writable<O.Option<Member>>
}) => {
  const { who } = fixture
  const network = HttpClient.make((request, url) =>
    Effect.sync(() => {
      fixture.seen(`${request.method} ${url.pathname}`)
      const response =
        url.pathname === "/api/v1/people/write-path"
          ? Response.json(PeopleWritePath.cases.Model.make({}))
          : Response.json([])
      return HttpClientResponse.fromWeb(request, response)
    })
  )
  return accessRegistry({
    network,
    model: O.some(Layer.succeed(AccessMemberApi.Client, fixture.model)),
    initialValues: [provideMember(who), [signedIn, O.some(admin)]]
  }).pipe(
    Effect.tap((registry) =>
      Effect.all(
        [
          AtomRegistry.mount(registry, peoplePage),
          AtomRegistry.mount(registry, setRole),
          AtomRegistry.mount(registry, remove)
        ],
        { concurrency: 1, discard: true }
      )
    )
  )
}

it.effect.each(["role", "removal"] as const)(
  "keeps an optimistic %s through a timed-out receipt read and uses the eventual authoritative list",
  Effect.fnUntraced(function* (
    operation: "role" | "removal"
  ): Effect.fn.Return<
    void,
    RosterFailure | RoleFailure | RemovalFailure | Atom.Failure<typeof auditEvents>,
    Scope.Scope
  > {
    info.mockClear()
    const sent = yield* Deferred.make<void>()
    const accept = yield* Deferred.make<void>()
    const retrying = yield* Deferred.make<void>()
    const caughtUp = yield* Deferred.make<void>()
    const requests: Array<string> = []
    const commandIds: Array<string> = []
    const waits: Array<ReadonlyArray<Query.AtLeast>> = []
    const commit = (id: string) =>
      Effect.sync(() => commandIds.push(id)).pipe(
        Effect.andThen(Deferred.succeed(sent, undefined)),
        Effect.andThen(Deferred.await(accept)),
        Effect.as(receipt)
      )
    const projected = { people: [dana, sam] }
    const behind = ConsistencyTimeout.make({
      view: "MemberRows",
      key: admin.organizationId,
      stream: receipt.stream,
      version: receipt.version
    })
    const changeRoleCall: ModelClient["ChangeRole"] = (_input, options) => commit(String(options?.commandId))
    const removeMemberCall: ModelClient["RemoveMember"] = (_input, options) => commit(String(options?.commandId))
    const readPeople: ModelClient["People"] = (_input, options) =>
      Effect.suspend(() => {
        const commits = Query.receiptsOf(options?.atLeast)
        if (A.isReadonlyArrayEmpty(commits)) return Effect.succeed(projected.people)
        waits.push(commits)
        if (waits.length === 1) return Effect.fail(behind)
        return Deferred.succeed(retrying, undefined).pipe(
          Effect.andThen(Deferred.await(caughtUp)),
          Effect.map(() => projected.people)
        )
      })
    const audit = vi.fn(emptyAuditTrail)
    const model = AccessMemberApi.Client.of({
      ChangeRole: changeRoleCall,
      RemoveMember: removeMemberCall,
      AuditTrail: audit,
      People: readPeople
    })
    const registry = yield* onModel({ model, seen: (route) => requests.push(route), who: asAdmin() })
    yield* AtomRegistry.mount(registry, peopleRows)
    yield* AtomRegistry.mount(registry, auditEvents)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true })
    if (operation === "role") changeRole(registry)({ person: sam, role: "editor" })
    else registry.set(remove, sam)
    yield* Deferred.await(sent)
    expect(registry.get(peopleRows)).toEqual(
      operation === "role"
        ? [
            { person: dana, saving: false },
            { person: Person.make(Struct.assign(sam, { role: "editor" as const })), saving: true }
          ]
        : [{ person: dana, saving: false }]
    )
    yield* Deferred.succeed(accept, undefined)
    yield* Deferred.await(retrying)
    expect(operation === "role" ? registry.get(setRole).waiting : registry.get(remove).waiting).toBe(true)
    expect(info).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("The list will show the change in a moment."))
    expect(waits).toEqual([receipt.commits, receipt.commits])
    expect(commandIds).toEqual([expect.stringMatching(/^[\da-f-]{36}$/i)])
    expect(audit).toHaveBeenCalledTimes(1)
    projected.people = [dana, reconciledSam]
    yield* Deferred.succeed(caughtUp, undefined)
    if (operation === "role") yield* AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true })
    else yield* AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true })
    yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true })
    expect(registry.get(peopleRows)).toEqual([
      { person: dana, saving: false },
      { person: reconciledSam, saving: false }
    ])
    expect(audit).toHaveBeenCalledTimes(2)
    expect(A.filter(requests, (route) => !Str.startsWith(route, "GET "))).toEqual([])
  })
)

it.effect(
  "explains both membership refusals in full through the shared error presenter",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const explain = sayMemberActRefusal({ actor: admin, person: dana })
    const last = yield* Effect.fail(Membership.LastAdmin.make({})).pipe(explain, Effect.flip)
    const absent = yield* Effect.fail(Membership.PersonNotFound.make({})).pipe(explain, Effect.flip)
    expect(sayError(last, { fields: {} }).sentence).toBe(
      "Dana Whitfield is the only admin of Prairie Tools. Make someone else an admin first."
    )
    expect(sayError(absent, { fields: {} }).sentence).toBe("That person is not a member of your organization.")
  })
)

it.effect.each([
  { refusal: Membership.LastAdmin.make({}), words: "only admin of Prairie Tools" },
  { refusal: Membership.PersonNotFound.make({}), words: "not a member of your organization" },
  { refusal: Membership.NotPermitted.make({ required: "admin", held: "viewer" }), words: "viewer" },
  { refusal: Membership.NotPermitted.make({ required: "admin", held: "none" }), words: "Prairie Tools" },
  { refusal: Membership.OperatorNotPermitted.make({}), words: "operator" }
])(
  "rolls back a model refusal with the existing words $words and sends no stored write",
  Effect.fnUntraced(function* ({
    refusal,
    words
  }: {
    readonly refusal: Membership.MembershipRefusal | Membership.LastAdmin
    readonly words: string
  }): Effect.fn.Return<void, RosterFailure, Scope.Scope> {
    toast.mockClear()
    const requests: Array<string> = []
    const changeRoleCall: ModelClient["ChangeRole"] = () => Effect.fail(refusal)
    const removeMemberCall: ModelClient["RemoveMember"] = () => Effect.fail(refusal)
    const model = AccessMemberApi.Client.of({
      ChangeRole: changeRoleCall,
      RemoveMember: removeMemberCall,
      People: listPeople,
      AuditTrail: emptyAuditTrail
    })
    const registry = yield* onModel({ model, seen: (route) => requests.push(route), who: asAdmin() })
    yield* AtomRegistry.mount(registry, peopleRows)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    changeRole(registry)({ person: dana, role: "viewer" })
    yield* Effect.exit(AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }))
    expect(registry.get(peopleRows)).toEqual([
      { person: dana, saving: false },
      { person: sam, saving: false }
    ])
    expect(toast).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        description: expect.stringContaining(words)
      })
    )
    expect(requests).toEqual(["GET /api/v1/people/write-path"])
  })
)

it.effect(
  "makes the writer unavailable when its site read fails",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Atom.Success<typeof people | typeof remove>, Scope.Scope> {
    const requests: Array<string> = []
    const network = HttpClient.make((request, url) =>
      Effect.sync(() => {
        requests.push(`${request.method} ${url.pathname}`)
        return HttpClientResponse.fromWeb(request, new Response(null, { status: 403 }))
      })
    )
    const registry = yield* accessRegistry({ network, model: O.none(), initialValues: [] })
    yield* AtomRegistry.mount(registry, people)
    yield* Effect.flip(AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }))
    registry.set(remove, sam)
    yield* Effect.flip(AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true }))
    expect(requests).toEqual(["GET /api/v1/people/write-path"])
  })
)

it.effect(
  "reuses the same command UUID when the first transport answer is lost",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RosterFailure | RoleFailure, Scope.Scope> {
    const ids: Array<string> = []
    const lost = RpcClientError.RpcClientError.make({
      reason: HttpClientError.HttpClientErrorSchema.fromHttpClientError(
        new HttpClientError.HttpClientError({
          reason: new HttpClientError.TransportError({
            request: HttpClientRequest.post("https://site.test/api/model/access/member")
          })
        })
      )
    })
    const changeRoleCall: ModelClient["ChangeRole"] = (_input, options) =>
      Effect.suspend(() => {
        ids.push(String(options?.commandId))
        if (ids.length === 1) {
          return Effect.fail(lost)
        }
        return Effect.succeed(receipt)
      })
    const model = AccessMemberApi.Client.of({
      ChangeRole: changeRoleCall,
      RemoveMember: acceptWrite,
      People: listPeople,
      AuditTrail: emptyAuditTrail
    })
    const requests: Array<string> = []
    const registry = yield* onModel({ model, seen: (route) => requests.push(route), who: asAdmin() })
    yield* AtomRegistry.mount(registry, people)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    changeRole(registry)({ person: sam, role: "editor" })
    yield* AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true })
    expect(ids).toEqual([expect.stringMatching(/^[\da-f-]{36}$/i), ids[0]])
    expect(A.filter(requests, (route) => !Str.startsWith(route, "GET "))).toEqual([])
  })
)

it.effect(
  "recovers an Add 202 using its signed receipts and accepts a list from which the added member was removed",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    RosterFailure | Atom.Failure<typeof refreshAfterAdd>,
    Scope.Scope
  > {
    const waits: Array<ReadonlyArray<Query.AtLeast>> = []
    const requests: Array<string> = []
    const changeRoleCall: ModelClient["ChangeRole"] = () =>
      Effect.die(Invariant.make({ message: "Add must not call ChangeRole" }))
    const removeMemberCall: ModelClient["RemoveMember"] = () =>
      Effect.die(Invariant.make({ message: "Add must not call RemoveMember" }))
    const readPeople: ModelClient["People"] = (_input, options) =>
      Effect.sync(() => {
        const commits = Query.receiptsOf(options?.atLeast)
        waits.push(commits)
        return A.isReadonlyArrayEmpty(commits) ? [dana, sam] : [dana]
      })
    const model = AccessMemberApi.Client.of({
      ChangeRole: changeRoleCall,
      RemoveMember: removeMemberCall,
      AuditTrail: emptyAuditTrail,
      People: readPeople
    })
    const registry = yield* onModel({ model, seen: (route) => requests.push(route), who: asAdmin() })
    yield* AtomRegistry.mount(registry, peopleRows)
    yield* AtomRegistry.mount(registry, refreshAfterAdd)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    registry.set(
      refreshAfterAdd,
      ListBehind.makeOption({
        person: sam,
        reason: Sentence.make("Sam Okafor was added. The list will show the change in a moment."),
        commits: O.some(receipt.commits)
      })
    )
    yield* AtomRegistry.getResult(registry, refreshAfterAdd, { suspendOnWaiting: true })
    expect(waits).toEqual([[], receipt.commits])
    expect(registry.get(peopleRows)).toEqual([{ person: dana, saving: false }])
    expect(requests).toEqual(["GET /api/v1/people/write-path"])
  })
)

it.effect(
  "drops an outstanding receipt and optimistic row when the page member switches organizations",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RosterFailure | RemovalFailure, Scope.Scope> {
    const who = Atom.make<O.Option<Member>>(O.some(admin))
    const waiting = yield* Deferred.make<void>()
    const requests: Array<string> = []
    const readPeople: ModelClient["People"] = (_input, options) =>
      A.isReadonlyArrayEmpty(Query.receiptsOf(options?.atLeast))
        ? Effect.succeed([dana, sam])
        : Deferred.succeed(waiting, undefined).pipe(Effect.andThen(Effect.never))
    const model = AccessMemberApi.Client.of({
      ChangeRole: acceptWrite,
      RemoveMember: acceptWrite,
      AuditTrail: emptyAuditTrail,
      People: readPeople
    })
    const registry = yield* onModel({ model, seen: (route) => requests.push(route), who })
    yield* AtomRegistry.mount(registry, peopleRows)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    registry.set(remove, sam)
    yield* Deferred.await(waiting)
    expect(registry.get(peopleRows)).toEqual([{ person: dana, saving: false }])
    registry.set(
      who,
      Member.makeOption(
        Struct.assign(admin, {
          id: MemberId.make("mem_elsewhere"),
          organizationId: OrganizationId.make("org_elsewhere")
        })
      )
    )
    yield* AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true })
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    expect(registry.get(peopleRows)).toEqual([
      { person: dana, saving: false },
      { person: sam, saving: false }
    ])
    expect(requests).toEqual(["GET /api/v1/people/write-path", "GET /api/v1/people/write-path"])
  })
)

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

/** What the server received for a change: its route, its {@link ChangeRole} payload (none for a removal),
 * and whether it was sent `keepalive`. */
type Sent = { readonly route: string; readonly payload: O.Option<ChangeRole>; readonly keptAlive: boolean }

/** The server's refusal of either change ({@link LastAdmin}): the organization would lose its last admin. */
const refusedWrite = Effect.map(LastAdmin.JsonValue.encodeEffect(lastAdmin), (problem) =>
  Response.json(problem, { status: 409 })
)

/** A {@link ListBehind} response for a change the server recorded before its list showed it: 202, the member as
 * recorded, and the decided sentence. */
const listBehindAnswer = (behind: ListBehind) =>
  ListBehind.JsonValue.encodeEffect(behind).pipe(Effect.map((json) => Response.json(json, { status: 202 })))

/**
 * For a role change ({@link setRole}) or removal ({@link remove}), each case records the press, what it sends and
 * shows while it waits, the people stored afterward, the server's success response, how the change settles and
 * what a refusal says.
 */
const byOperation = {
  role: {
    press: (registry: AtomRegistry.AtomRegistry) => changeRole(registry)({ person: dana, role: "editor" }),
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
        // The path of a read; a write is neither of the two reads below.
        const read = request.method === "GET" ? url.pathname : ""
        if (read === "/api/v1/people/write-path") {
          return HttpClientResponse.fromWeb(request, Response.json(PeopleWritePath.cases.Stored.make({})))
        }
        if (read === "/api/v1/people") {
          reads.people += 1
          const json = yield* Person.Collection.JsonValue.encodeEffect(stored.list).pipe(Effect.orDie)
          return HttpClientResponse.fromWeb(request, Response.json(json))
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
    const model = auditModel(
      Effect.fnUntraced(function* (): Effect.fn.Return<AuditTrail> {
        activity.count += 1
        if (activity.count === 2) yield* Deferred.succeed(refreshedActivity, undefined)
        return []
      })
    )
    const registry = yield* accessRegistry({ network, model, initialValues: [] })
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

it.each([
  { situation: "one admin", list: [dana, sam], only: [true, false] },
  { situation: "two admins", list: [dana, samAsAdmin], only: [false, false] },
  { situation: "no admin", list: [danaAsEditor, sam], only: [false, false] }
] as const)("says who is the only admin of a list with $situation", ({ list, only }) => {
  expect(A.map(list, (person) => isOnlyAdmin({ people: list, person }))).toEqual(only)
})

it.effect(
  "holds the first admin's Remove as soon as the second is made an editor, before the server answers",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RosterFailure, Scope.Scope> {
    const sent = yield* Deferred.make<void>()
    const neverAnswers: ModelClient["ChangeRole"] = () =>
      Deferred.succeed(sent, undefined).pipe(Effect.andThen(Effect.never))
    const twoAdmins: ModelClient["People"] = () => Effect.succeed([dana, samAsAdmin])
    const model = AccessMemberApi.Client.of({
      ChangeRole: neverAnswers,
      RemoveMember: acceptWrite,
      People: twoAdmins,
      AuditTrail: emptyAuditTrail
    })
    const registry = yield* onModel({ model, seen: () => undefined, who: asAdmin() })
    yield* AtomRegistry.mount(registry, people)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    const onlyAdminOf = (person: Person) => {
      const cell = registry.get(removeCellOf(person.memberId))
      assert(O.isSome(cell), `${person.name}'s Remove is drawn`)
      return cell.value.onlyAdmin
    }
    expect([onlyAdminOf(dana), onlyAdminOf(samAsAdmin)]).toEqual([false, false])
    changeRole(registry)({ person: samAsAdmin, role: "editor" })
    yield* Deferred.await(sent)
    expect([onlyAdminOf(dana), onlyAdminOf(samAsAdmin)]).toEqual([true, false])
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
        if (url.pathname === "/api/v1/people/write-path") {
          return HttpClientResponse.fromWeb(request, Response.json(PeopleWritePath.cases.Stored.make({})))
        }
        if (request.method === "GET" && url.pathname !== "/api/v1/people") {
          return HttpClientResponse.fromWeb(request, Response.json([]))
        }
        if (request.method === "GET") return HttpClientResponse.fromWeb(request, Response.json(body))
        yield* Deferred.succeed(arrived, url.pathname)
        const response = yield* Deferred.await(answer)
        return HttpClientResponse.fromWeb(request, response)
      })
    )
    const registry = yield* accessRegistry({ network, model: O.none(), initialValues: [[signedIn, O.some(actor)]] })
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
      expect(removeProps.value.onlyAdmin).toBe(false)
      // Dana is the list's only admin: her Remove asks nothing and says why beside it, the whole reason its description.
      const danaRemove = registry.get(removeCellOf(dana.memberId))
      assert(O.isSome(danaRemove), "Dana's Remove is drawn")
      expect(danaRemove.value.onlyAdmin).toBe(true)
      const held = textOf(PeopleTableRemoveCell(danaRemove.value))
      expect(held).toContain("Only admin")
      expect(held).toContain("Dana Whitfield is the only admin. Make someone else an admin first.")
      expect(held).not.toContain("They lose access")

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
        request: HttpClientRequest.HttpClientRequest,
        url: URL
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        if (url.pathname === "/api/v1/people/write-path") {
          return HttpClientResponse.fromWeb(request, Response.json(PeopleWritePath.cases.Stored.make({})))
        }
        if (request.method === "GET") return HttpClientResponse.fromWeb(request, Response.json([]))
        const init = yield* Effect.serviceOption(FetchHttpClient.RequestInit)
        yield* Deferred.succeed(
          arrived,
          O.exists(init, (given) => given.keepalive === true)
        )
        return yield* Effect.never
      })
    )
    const registry = yield* accessRegistry({ network, model: O.none(), initialValues: [[signedIn, O.some(admin)]] })
    yield* AtomRegistry.mount(registry, addOpen)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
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

it.effect(
  "enables the newest directory change on stored People and explains a stale confirmation",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    | RosterFailure
    | Atom.Failure<typeof directoryChanges | typeof confirmDirectoryChange | typeof dismissDirectoryChange>
    | void,
    Scope.Scope
  > {
    toast.mockClear()
    const base = "/api/v1/people/directory-changes"
    const old = HeldDirectoryKey.make({ linkId: "staff-1", revision: 2 })
    const latest = HeldDirectoryKey.make({ linkId: "staff-1", revision: 3 })
    const reason = Sentence.make("A newer directory change replaced this one.")
    const sends: Array<{ readonly path: string; readonly key: O.Option<HeldDirectoryKey> }> = []
    const decodeKey = S.decodeOption(S.fromJsonString(HeldDirectoryKey))
    const network = HttpClient.make((request, url) =>
      Effect.sync(() => {
        if (url.pathname === "/api/v1/people/write-path") {
          return HttpClientResponse.fromWeb(request, Response.json(PeopleWritePath.cases.Stored.make({})))
        }
        if (request.method === "GET") {
          return HttpClientResponse.fromWeb(
            request,
            Response.json(
              url.pathname === base
                ? [
                    {
                      kind: "ViewerGrant",
                      key: latest,
                      organizationId: admin.organizationId,
                      memberId: "mem_marcus",
                      userId: "usr_marcus",
                      name: "Marcus Oyelaran",
                      arrivedAt: "2026-12-16T14:00:00.000Z",
                      role: "viewer"
                    }
                  ]
                : []
            )
          )
        }
        const key =
          request.body instanceof HttpBody.Uint8Array
            ? decodeKey(new TextDecoder().decode(request.body.body))
            : O.none()
        sends.push({ path: url.pathname, key })
        const response = O.exists(key, (reviewed) => reviewed.revision === old.revision)
          ? Response.json(DirectoryChangeRefused.make({ reason }), { status: 409 })
          : new Response(null, { status: 204 })
        return HttpClientResponse.fromWeb(request, response)
      })
    )
    const registry = yield* accessRegistry({
      network,
      model: O.none(),
      initialValues: [[signedIn, O.some(admin)], provideMember(Atom.make<O.Option<Member>>(O.some(admin)))]
    })
    yield* AtomRegistry.mount(registry, directoryChanges)
    yield* AtomRegistry.mount(registry, confirmDirectoryChange)
    yield* AtomRegistry.mount(registry, dismissDirectoryChange)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    const latestChanges = yield* AtomRegistry.getResult(registry, directoryChanges, { suspendOnWaiting: true })
    expect(A.map(latestChanges, (change) => change.key)).toEqual([latest])
    const page = drawPeople(registry)
    expect(page).toContain("Marcus Oyelaran")
    const confirm = /<button\b[^>]*>Confirm<\/button>/.exec(page)
    assert.isNotNull(confirm)
    expect(confirm[0]).not.toMatch(/\sdisabled(?:=|\s|>)/)

    registry.set(confirmDirectoryChange, old)
    const refused = yield* AtomRegistry.getResult(registry, confirmDirectoryChange, { suspendOnWaiting: true }).pipe(
      Effect.flip
    )
    expect(refused).toEqual(DirectoryChangeRefused.make({ reason }))
    expect(toast).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        description: expect.stringContaining(reason)
      })
    )

    registry.set(confirmDirectoryChange, latest)
    yield* AtomRegistry.getResult(registry, confirmDirectoryChange, { suspendOnWaiting: true })
    registry.set(dismissDirectoryChange, latest)
    yield* AtomRegistry.getResult(registry, dismissDirectoryChange, { suspendOnWaiting: true })
    expect(sends).toEqual([
      { path: base + "/confirm", key: O.some(old) },
      { path: base + "/confirm", key: O.some(latest) },
      { path: base + "/dismiss", key: O.some(latest) }
    ])
  }, Effect.scoped)
)

it.effect(
  "the address selects one admin view and never opens it for a viewer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const network = HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(request, Response.json([]))))
    const registry = yield* accessRegistry({ network, model: O.none(), initialValues: [[signedIn, O.some(admin)]] })
    const draw = (props: React.ComponentProps<typeof PeoplePage>) =>
      ReactDOMServer.renderToStaticMarkup(
        React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(PeoplePage, props))
      )
    const peoplePageHtml = draw({})
    expect(peoplePageHtml).toContain("People views")
    expect(peoplePageHtml).not.toContain("Create team")
    expect(peoplePageHtml).not.toContain("Define role")
    const teamsPage = draw({ view: "teams" })
    expect(teamsPage).toContain("Create team")
    expect(teamsPage).not.toContain("Define role")
    expect(teamsPage).not.toContain("Add a person")
    const rolesPage = draw({ view: "roles" })
    expect(rolesPage).toContain("Define role")
    expect(rolesPage).not.toContain("Create team")
    const viewer = Member.make(Struct.assign(admin, { role: "viewer" as const }))
    const reader = yield* accessRegistry({ network, model: O.none(), initialValues: [[signedIn, O.some(viewer)]] })
    const refused = ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        RegistryContext.Provider,
        { value: reader },
        React.createElement(PeoplePage, { view: "teams" })
      )
    )
    expect(refused).not.toContain("People views")
    expect(refused).not.toContain("Create team")
  })
)

it.effect(
  "a rename and a confirmed deletion address only the team that opened the dialog",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const requests: Array<string> = []
    const id = TeamId.make("team_floor")
    const network = HttpClient.make((request, url) => {
      const body = request.body instanceof HttpBody.Uint8Array ? new TextDecoder().decode(request.body.body) : ""
      requests.push(`${request.method} ${url.pathname}${body}`)
      const response =
        request.method === "POST"
          ? Response.json({ id, name: "Dispatch", members: [] })
          : new Response(null, { status: 204 })
      return Effect.succeed(HttpClientResponse.fromWeb(request, response))
    })
    const registry = yield* accessRegistry({ network, model: O.none(), initialValues: [[signedIn, O.some(admin)]] })
    const editor = teamEditorOf(id)
    yield* AtomRegistry.mount(registry, editor)
    yield* AtomRegistry.mount(registry, renameNamedTeam)
    yield* AtomRegistry.mount(registry, deleteNamedTeam)
    const send = (message: TeamEditorState.Message) => registry.set(editor, message)
    send(TeamEditorState.Message.Open({ name: "Receiving" }))
    send(TeamEditorState.Message.Edit({ name: "Dispatch" }))
    send(TeamEditorState.Message.Rename())
    yield* AtomRegistry.getResult(registry, renameNamedTeam, { suspendOnWaiting: true }).pipe(Effect.orDie)
    send(TeamEditorState.Message.Open({ name: "Dispatch" }))
    send(TeamEditorState.Message.Ask())
    send(TeamEditorState.Message.Keep())
    expect(requests).toEqual(['POST /api/v1/people/teams/team_floor{"name":"Dispatch"}'])
    send(TeamEditorState.Message.Ask())
    registry.set(teamEditorOf(TeamId.make("team_other")), TeamEditorState.Message.Delete())
    send(TeamEditorState.Message.Delete())
    yield* AtomRegistry.getResult(registry, deleteNamedTeam, { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(requests).toEqual([
      'POST /api/v1/people/teams/team_floor{"name":"Dispatch"}',
      "DELETE /api/v1/people/teams/team_floor"
    ])
  })
)
it.effect(
  "Roles lists each granted permission in words, without exposing plugin keys",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const roles = [
      {
        name: "floor-lead",
        base: "admin",
        permissions: { organization: [], member: ["update"], team: ["delete"], invitation: [], ac: ["read"] }
      }
    ]
    const network = HttpClient.make((request, url) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(request, Response.json(url.pathname === "/api/v1/people/roles" ? roles : []))
      )
    )
    const registry = yield* accessRegistry({ network, model: O.none(), initialValues: [[signedIn, O.some(admin)]] })
    yield* AtomRegistry.getResult(registry, definedRoles, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        RegistryContext.Provider,
        { value: registry },
        React.createElement(PeoplePage, { view: "roles" })
      )
    )
    expect(markup).toContain("floor-lead")
    expect(markup).toContain("Change people’s roles, Delete teams, View roles")
    expect(markup).not.toContain("ac:read")
    expect(markup).not.toContain("Create teams")
  })
)
