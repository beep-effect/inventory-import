/**
 * The service binding, as a test has it: an `HttpClient` whose every request is answered by the model Worker's own
 * `fetch` in this process, with no socket and no deploy. A Worker reaches the model's Worker the same way over its
 * binding (a request in, a response out), so a client given this one sends what the site's Worker will send. And the
 * kernel's session lookup the tests run the Worker's own sessions over: one header names a person below, a call with
 * none is refused, and the people below are still in their organizations. And the
 * twins of the catalog's two stores, for a test that hosts the catalog without a D1 database: a test only, since the
 * Worker hosts it on D1 (`catalogStoresOn`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Headers from "effect/http/Headers"
import type * as HttpClient from "effect/http/HttpClient"

import { Memory } from "@alchemy.run/better-auth/Memory"
import * as Domain from "@alchemy.run/domain"
import type { MemoryDB } from "better-auth/adapters/memory"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessMemoryRef, MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { suggestionPassMemory } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict, noOperator } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { processReceiptKey, workerOn } from "@inventory/model-app/Models"
import { Actor } from "@inventory/usage-domain/Actor/Actor.context"

import { sessionsOver } from "../../src/SignIn.layer.ts"
import type { SignUp, SiteAuthError } from "./signIn.ts"
import { authStore, signedInMember } from "./signIn.ts"
import { throughBinding } from "./throughBinding.ts"

/** An editor of one organization, and an admin of another. */
export const ana: Actor = Actor.make({
  organizationId: OrganizationId.make("org_prairie"),
  memberId: MemberId.make("ana"),
  role: "editor"
})
export const hal: Actor = Actor.make({
  organizationId: OrganizationId.make("org_harbor"),
  memberId: MemberId.make("hal"),
  role: "admin"
})

/** The header a test call names its person in. */
const header = "x-test-person"

/** The member record for a signed-in test actor. */
const memberOf = (actor: Actor): Member =>
  Member.make({
    id: actor.memberId,
    name: `Member ${actor.memberId}`,
    role: actor.role,
    organizationId: actor.organizationId,
    organizationName: `Organization ${actor.organizationId}`
  })

/** The headers of a call made as `actor`. */
export const as = (actor: Actor) => ({ headers: R.singleton(header, actor.memberId) })

/**
 * The kernel's `SessionLookup` the tests run the Worker's own sessions over: a call's verdict is the person its header
 * names, or `NotSignedIn`, and the supplied members are still in their own organizations.
 */
export const sessionsForMembers = (actors: ReadonlyArray<Actor>) =>
  Layer.sync(SessionLookup, () => {
    const people = HashMap.fromIterable<string, Actor>(A.map(actors, (actor) => [actor.memberId, actor] as const))
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(function* (
      headers: Headers.Headers
    ): Effect.fn.Return<SessionVerdict, NotSignedIn> {
      const named = yield* O.flatMap(Headers.get(headers, header), (name) => HashMap.get(people, name)).pipe(
        Effect.fromOption,
        Effect.mapError(() => NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      )
      const at = yield* DateTime.now
      return SessionVerdict.judged({
        member: memberOf(named),
        at,
        sessionEnds: O.none(),
        operator: false,
        impersonator: O.none()
      })
    })
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
      function* (asked): Effect.fn.Return<O.Option<Member>> {
        return yield* people.pipe(
          HashMap.get(asked.id),
          O.filter((actor) => actor.organizationId === asked.organizationId),
          O.map(memberOf),
          Effect.succeed
        )
      }
    )
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })

/** The usual two signed-in members of the model Worker tests. */
export const PeopleStillIn = sessionsForMembers([ana, hal])

/**
 * The catalog's `DraftStore` and `ItemRowStore` as their twins in memory, each test its own: what a fast test of the
 * Worker's composition gives `modelsOn` in place of the D1 stores.
 */
export const CatalogTwins = Layer.mergeAll(
  Layer.provideMerge(suggestionPassMemory, draftRowsMemory),
  Layer.provideMerge(HeldItemsMemory, itemRowsMemory),
  Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)
)

/** A membership as the directory holds it for a signed-in account. */
export const membershipOf = ({
  member,
  userId,
  name,
  organizationName
}: {
  readonly member: SignUp
  readonly userId: string
  readonly name: string
  readonly organizationName: string
}) =>
  MemoryMembership.make({
    member: Member.make({
      id: member.memberId,
      name,
      role: member.role,
      organizationId: member.organizationId,
      organizationName
    }),
    link: MembershipLink.cases.Linked.make({ userId: UserId.make(userId) }),
    joinedAt: O.none()
  })

/** A client reaching the Worker's own session lookup and fetch over the memory host. */
export const signedInWorker = Effect.fnUntraced(function* ({
  store,
  memberships
}: {
  readonly store: MemoryDB
  readonly memberships: ReadonlyArray<MemoryMembership>
}): Effect.fn.Return<HttpClient.HttpClient, never, Scope.Scope> {
  const seeds = yield* MemoryMembership.Collection.encodeEffect(memberships).pipe(Effect.orDie)
  const { fetch } = yield* workerOn({
    platform: Domain.InMemory,
    sessions: sessionsOver({
      auth: Memory(store),
      directory: MemberDirectory.memory.pipe(Layer.provide(AccessMemoryRef.seeded({ memberships: seeds }))),
      secureCookies: false
    }),
    catalogStores: CatalogTwins,
    accessStores: AccessModelStoresMemory,
    knowledgeStores: KnowledgeModelStoresMemory,
    receipts: processReceiptKey,
    telemetry: Layer.empty
  })
  const scope = yield* Effect.scope
  return throughBinding({ fetch, scope })
})

/** A client and cookie from the same sign-in and directory membership, owned by the test scope. */
export const workerForMember = Effect.fnUntraced(function* ({
  member,
  name,
  organizationName
}: {
  readonly member: SignUp
  readonly name: string
  readonly organizationName: string
}): Effect.fn.Return<
  { readonly client: HttpClient.HttpClient; readonly headers: { readonly cookie: string } },
  SiteAuthError,
  Scope.Scope
> {
  const store = authStore()
  const { userId, cookie } = yield* signedInMember({ store, member, secureCookies: false })
  const client = yield* signedInWorker({
    store,
    memberships: [membershipOf({ member, userId, name, organizationName })]
  })
  return { client, headers: R.singleton("cookie", cookie) }
})

/** The address of an Api on the test binding, which accepts any host. */
export const at = (path: string): string => `http://model${path}`

/** A staging request with one unmatched mapping per catalog field. */
export const stageRequest = Effect.fnUntraced(function* (
  importId: ImportId
): Effect.fn.Return<StageImport.Command, S.SchemaError> {
  const columns = yield* ColumnsText.encodeEffect(
    fieldColumnsOf(A.map(fields, (field) => ColumnMatch.cases.None.make({ field })))
  )
  return yield* StageImport.Command.makeEffect({ importId, fileName: "items.csv", rows: 3, columns }).pipe(
    Effect.mapError((issue) => new S.SchemaError(issue))
  )
})
