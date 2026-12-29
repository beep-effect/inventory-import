import { RegistryContext } from "@effect/atom-react"
import { assert, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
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

import { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import { OrganizationSetUp } from "@inventory/access-contract/People/OrganizationSetUp.read"
import { LastAdmin, OrganizationNotSetUp } from "@inventory/access-contract/People/People.rejection"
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
import { organizationNotSetUpSentence } from "@inventory/access-domain/People/LastAdmin.rules"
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
  askPeopleAgain,
  changeRole,
  organizationSetUp,
  people,
  peoplePage,
  peopleRows,
  peopleWritable,
  refreshAfterAdd,
  remove,
  setRole,
  setUpFailed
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
import { accessRegistry, mount, readingModel } from "../Fixtures.ts"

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

// The page's member as most cases have it: the admin, in an atom of the case's own.
const asAdmin = () => Atom.make<O.Option<Member>>(O.some(admin))

it.effect(
  "reads and changes people through the access model alone, which refuses a change where nobody has set up the organization",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RosterFailure, Scope.Scope> {
    toast.mockClear()
    const requests: Array<string> = []
    const hosted = Access.layer(AccessHandlers).pipe(
      Layer.provide(AccessModelStoresMemory),
      Layer.provide(Domain.InMemory),
      Layer.merge(Layer.succeed(Session, (effect) => Effect.provideService(effect, CurrentActor, adminActor)))
    )
    const access = yield* AccessMemberApi.layerClientInProcess.pipe(Layer.provide(hosted), Layer.build)
    const network = HttpClient.make((request, url) =>
      Effect.sync(() => {
        requests.push(`${request.method} ${url.pathname}`)
        return HttpClientResponse.fromWeb(request, Response.json(OrganizationSetUp.cases.NotSetUp.make({})))
      })
    )
    const registry = yield* accessRegistry({
      network,
      model: access.pipe(Layer.succeedContext, O.some),
      initialValues: [provideMember(asAdmin())]
    })
    yield* AtomRegistry.mount(registry, people)
    const listed = yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    expect(listed).toEqual([])
    // The screen draws no control here, so this is a change sent anyway: an older tab, or a direct call.
    changeRole(registry)({ person: sam, role: "editor" })
    const role = yield* Effect.result(AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }))
    registry.set(remove, sam)
    const removal = yield* Effect.result(AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true }))
    const notSetUp = OrganizationNotSetUp.make({ reason: organizationNotSetUpSentence })
    assertFailure(role, notSetUp)
    assertFailure(removal, notSetUp)
    expect(toast).toHaveBeenCalledTimes(2)
    expect(toast).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ description: expect.stringContaining(organizationNotSetUpSentence) })
    )
    expect(toast).not.toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ description: expect.stringContaining("not a member") })
    )
    expect(A.filter(requests, (route) => !Str.startsWith(route, "GET "))).toEqual([])
  })
)

/** The People page on the access model `model`, for the page member `who` signed in as `signed`. The site answers only
 * whether the organization is set up, by `setUp`. */
const onSite = (fixture: {
  readonly model: ModelClient
  readonly seen: (route: string) => void
  readonly setUp: Effect.Effect<Response>
  readonly signed: Member
  readonly who: Atom.Writable<O.Option<Member>>
}) => {
  const network = HttpClient.make((request, url) =>
    Effect.suspend(() => {
      fixture.seen(`${request.method} ${url.pathname}`)
      const answer = url.pathname === "/api/v1/people/set-up" ? fixture.setUp : Effect.sync(() => Response.json([]))
      return Effect.map(answer, (response) => HttpClientResponse.fromWeb(request, response))
    })
  )
  return accessRegistry({
    network,
    model: O.some(Layer.succeed(AccessMemberApi.Client, fixture.model)),
    initialValues: [provideMember(fixture.who), [signedIn, O.some(fixture.signed)]]
  }).pipe(
    Effect.tap((registry) =>
      Effect.all(
        [
          AtomRegistry.mount(registry, signedIn),
          AtomRegistry.mount(registry, peoplePage),
          AtomRegistry.mount(registry, setRole),
          AtomRegistry.mount(registry, remove)
        ],
        { concurrency: 1, discard: true }
      )
    )
  )
}

/** Waits until the page knows whether the organization is set up, and keeps the answer. */
const setUpKnown = Effect.fnUntraced(function* (
  registry: AtomRegistry.AtomRegistry
): Effect.fn.Return<void, never, Scope.Scope> {
  yield* AtomRegistry.mount(registry, organizationSetUp)
  yield* AtomRegistry.toStream(registry, organizationSetUp).pipe(Stream.filter(O.isSome), Stream.runHead)
})

const saysSetUp = () => Response.json(OrganizationSetUp.cases.SetUp.make({}))
const saysNotSetUp = () => Response.json(OrganizationSetUp.cases.NotSetUp.make({}))

/** {@link onSite} for the admin of an organization that is set up. */
const onModel = (fixture: Pick<Parameters<typeof onSite>[0], "model" | "seen" | "who">) =>
  onSite({ ...fixture, setUp: Effect.sync(saysSetUp), signed: admin })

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
  { refusal: Membership.OperatorNotPermitted.make({}), words: "operator" },
  {
    refusal: Membership.OrganizationNotFounded.make({}),
    words: "People can be changed once an operator has set up this organization."
  }
])(
  "rolls back a model refusal with the existing words $words and sends nothing else",
  Effect.fnUntraced(function* ({
    refusal,
    words
  }: {
    readonly refusal: Membership.MembershipRefusal | Membership.LastAdmin
    readonly words: string
  }): Effect.fn.Return<void, RosterFailure, Scope.Scope> {
    toast.mockClear()
    const requests: Array<string> = []
    const keptAlive: Array<boolean> = []
    const refused = Effect.serviceOption(FetchHttpClient.RequestInit).pipe(
      Effect.map((init) => keptAlive.push(O.exists(init, (given) => given.keepalive === true))),
      Effect.andThen(Effect.fail(refusal))
    )
    const changeRoleCall: ModelClient["ChangeRole"] = () => refused
    const removeMemberCall: ModelClient["RemoveMember"] = () => refused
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
    // A change pressed just before the page is left still reaches the server.
    expect(keptAlive).toEqual([true])
    expect(requests).toEqual(["GET /api/v1/people/set-up"])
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
    expect(requests).toEqual(["GET /api/v1/people/set-up"])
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
    yield* setUpKnown(registry)
    expect(registry.get(peopleWritable)).toBe(true)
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
    // The first organization's answer never offers a control in the second.
    expect(registry.get(peopleWritable)).toBe(false)
    yield* AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true })
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* setUpKnown(registry)
    expect(registry.get(peopleRows)).toEqual([
      { person: dana, saving: false },
      { person: sam, saving: false }
    ])
    expect(requests).toEqual(["GET /api/v1/people/set-up", "GET /api/v1/people/set-up"])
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
    yield* setUpKnown(registry)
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

const readOnlyLine =
  "You can read this list but not change it. People can be changed once an operator has set up this organization."

it.effect.each([
  { role: "editor", organization: "set up", setUp: Effect.sync(saysSetUp), canEdit: false, line: false },
  { role: "admin", organization: "set up", setUp: Effect.sync(saysSetUp), canEdit: true, line: false },
  { role: "viewer", organization: "not set up", setUp: Effect.sync(saysNotSetUp), canEdit: false, line: false },
  { role: "admin", organization: "not set up", setUp: Effect.sync(saysNotSetUp), canEdit: false, line: true }
] as const)(
  "gates Add, Remove and editable roles for a $role of an organization that is $organization",
  Effect.fnUntraced(function* ({
    role,
    setUp,
    canEdit,
    line
  }: {
    readonly role: Role
    readonly setUp: Effect.Effect<Response>
    readonly canEdit: boolean
    readonly line: boolean
  }): Effect.fn.Return<void, RosterFailure | Atom.Failure<typeof auditEvents>, Scope.Scope> {
    table.mockClear()
    const actor = Member.make(Struct.assign(admin, { role }))
    const withoutEmail = Person.make(
      Struct.assign(sam, { memberId: MemberId.make("mem_lee"), userId: O.none(), name: "Lee", email: O.none() })
    )
    const arrived = yield* Deferred.make<MemberId>()
    const answer = yield* Deferred.make<void>()
    const lastAdmin: ModelClient["ChangeRole"] = ({ memberId }) =>
      Deferred.succeed(arrived, memberId).pipe(
        Effect.andThen(Deferred.await(answer)),
        Effect.andThen(Effect.fail(Membership.LastAdmin.make({})))
      )
    const threePeople: ModelClient["People"] = () => Effect.succeed([sam, dana, withoutEmail])
    const model = AccessMemberApi.Client.of({
      ChangeRole: lastAdmin,
      RemoveMember: acceptWrite,
      People: threePeople,
      AuditTrail: emptyAuditTrail
    })
    const who = Atom.make<O.Option<Member>>(O.some(actor))
    const registry = yield* onSite({ model, seen: () => undefined, setUp, signed: actor, who })
    yield* AtomRegistry.mount(registry, people)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* setUpKnown(registry)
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
    expect(Str.includes(readOnlyLine)(page)).toBe(line)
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
      const changed = yield* Deferred.await(arrived)
      expect(changed).toBe(sam.memberId)
      expect(roleOf(sam).props).toMatchObject({ value: "editor", disabled: true })
      expect(roleOf(dana).props).toMatchObject({ value: "admin", disabled: false })

      yield* Deferred.succeed(answer, undefined)
      const result = yield* AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }).pipe(Effect.result)
      assertFailure(
        result,
        LastAdmin.make({
          reason: Sentence.make("Sam Okafor is the only admin of Prairie Tools. Make someone else an admin first.")
        })
      )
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
  "keeps the list without controls, and says what could not be read, where it cannot tell whether the organization is set up",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RosterFailure, Scope.Scope> {
    table.mockClear()
    const model = AccessMemberApi.Client.of({
      ChangeRole: acceptWrite,
      RemoveMember: acceptWrite,
      People: listPeople,
      AuditTrail: emptyAuditTrail
    })
    const registry = yield* onSite({
      model,
      seen: () => undefined,
      setUp: Effect.sync(() => new Response(null, { status: 503 })),
      signed: admin,
      who: asAdmin()
    })
    yield* AtomRegistry.mount(registry, people)
    yield* AtomRegistry.mount(registry, setUpFailed)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* AtomRegistry.toStream(registry, setUpFailed).pipe(Stream.filter(O.isSome), Stream.runHead)
    const page = drawPeople(registry)
    expect(page).toContain("Whether people can be changed could not be read")
    expect(page).toContain("Try again")
    expect(page).not.toContain("The people could not be loaded")
    expect(page).not.toContain(readOnlyLine)
    expect(page).not.toContain("Add a person")
    // The list was read, so it is drawn, without Remove.
    expect(table).toHaveBeenCalledTimes(1)
    const drawn = table.mock.lastCall?.[0].binding
    assertDefined(drawn)
    assertNone(A.findFirst(drawn.display, (column) => column.id === "actions"))
    assertNone(registry.get(removeCellOf(sam.memberId)))
  })
)

it.effect(
  "gives back no control while a failed read of the set-up is asked again, though an earlier one said it is set up",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RosterFailure, Scope.Scope> {
    const model = AccessMemberApi.Client.of({
      ChangeRole: acceptWrite,
      RemoveMember: acceptWrite,
      People: listPeople,
      AuditTrail: emptyAuditTrail
    })
    const retried = yield* Deferred.make<void>()
    const answer = yield* Deferred.make<void>()
    const heldAnswer = Deferred.succeed(retried, undefined).pipe(
      Effect.andThen(Deferred.await(answer)),
      Effect.map(saysSetUp)
    )
    // What the site answers now, however often it is asked. The test sets it before each step.
    const answering = yield* Ref.make<Effect.Effect<Response>>(Effect.sync(saysSetUp))
    const setUp = answering.pipe(Ref.get, Effect.flatten)
    const registry = yield* onSite({ model, seen: () => undefined, setUp, signed: admin, who: asAdmin() })
    yield* AtomRegistry.mount(registry, people)
    yield* AtomRegistry.mount(registry, peopleWritable)
    yield* AtomRegistry.mount(registry, setUpFailed)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* setUpKnown(registry)
    expect(registry.get(peopleWritable)).toBe(true)

    // Opening the page again asks again, and that read fails.
    yield* Ref.set(
      answering,
      Effect.sync(() => new Response(null, { status: 503 }))
    )
    registry.refresh(peoplePage)
    yield* AtomRegistry.toStream(registry, setUpFailed).pipe(Stream.filter(O.isSome), Stream.runHead)
    expect(registry.get(peopleWritable)).toBe(false)

    yield* Ref.set(answering, heldAnswer)
    registry.set(askPeopleAgain, undefined)
    yield* Deferred.await(retried)
    expect(registry.get(peopleWritable)).toBe(false)
    assertNone(registry.get(removeCellOf(sam.memberId)))
    expect(drawPeople(registry)).not.toContain("Add a person")

    yield* Deferred.succeed(answer, undefined)
    yield* setUpKnown(registry)
    expect(registry.get(peopleWritable)).toBe(true)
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
        if (url.pathname === "/api/v1/people/set-up") return HttpClientResponse.fromWeb(request, saysSetUp())
        if (request.method === "GET") return HttpClientResponse.fromWeb(request, Response.json([]))
        const init = yield* Effect.serviceOption(FetchHttpClient.RequestInit)
        yield* Deferred.succeed(
          arrived,
          O.exists(init, (given) => given.keepalive === true)
        )
        return yield* Effect.never
      })
    )
    const registry = yield* accessRegistry({
      network,
      model: readingModel({ people: listPeople, read: emptyAuditTrail }),
      initialValues: [[signedIn, O.some(admin)]]
    })
    yield* AtomRegistry.mount(registry, signedIn)
    yield* AtomRegistry.mount(registry, addOpen)
    yield* setUpKnown(registry)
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
  "enables the newest directory change where the organization is set up and explains a stale confirmation",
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
        if (url.pathname === "/api/v1/people/set-up") return HttpClientResponse.fromWeb(request, saysSetUp())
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
      model: readingModel({ people: listPeople, read: emptyAuditTrail }),
      initialValues: [[signedIn, O.some(admin)], provideMember(Atom.make<O.Option<Member>>(O.some(admin)))]
    })
    yield* AtomRegistry.mount(registry, signedIn)
    yield* AtomRegistry.mount(registry, directoryChanges)
    yield* AtomRegistry.mount(registry, confirmDirectoryChange)
    yield* AtomRegistry.mount(registry, dismissDirectoryChange)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* setUpKnown(registry)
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
  "offers to dismiss a held directory change but not to confirm it before the organization is set up",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    RosterFailure | Atom.Failure<typeof directoryChanges>,
    Scope.Scope
  > {
    const held = {
      kind: "ViewerGrant",
      key: { linkId: "staff-1", revision: 3 },
      organizationId: admin.organizationId,
      memberId: "mem_marcus",
      userId: "usr_marcus",
      name: "Marcus Oyelaran",
      arrivedAt: "2026-12-16T14:00:00.000Z",
      role: "viewer"
    }
    const network = HttpClient.make((request, url) =>
      Effect.sync(() => {
        if (url.pathname === "/api/v1/people/set-up") return HttpClientResponse.fromWeb(request, saysNotSetUp())
        const changes = url.pathname === "/api/v1/people/directory-changes" ? [held] : []
        return HttpClientResponse.fromWeb(request, Response.json(changes))
      })
    )
    const registry = yield* accessRegistry({
      network,
      model: readingModel({ people: listPeople, read: emptyAuditTrail }),
      initialValues: [[signedIn, O.some(admin)], provideMember(Atom.make<O.Option<Member>>(O.some(admin)))]
    })
    yield* AtomRegistry.mount(registry, signedIn)
    yield* AtomRegistry.mount(registry, directoryChanges)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true })
    yield* setUpKnown(registry)
    yield* AtomRegistry.getResult(registry, directoryChanges, { suspendOnWaiting: true })
    const page = drawPeople(registry)
    expect(page).toContain("Marcus Oyelaran")
    expect(page).toMatch(/<button\b[^>]*>Dismiss<\/button>/)
    expect(page).not.toMatch(/<button\b[^>]*>Confirm<\/button>/)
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
