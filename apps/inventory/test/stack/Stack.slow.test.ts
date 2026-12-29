/**
 * Deploys the app stack on Alchemy's local providers and exercises it over HTTP. A test user signs in with a
 * session cookie, uploads the clean sample, confirms the import and reads back 25 items. The harness checks that
 * no file it writes contains the generated sign-in secret. It removes its local database of accounts and sessions.
 *
 * **Details**
 *
 * The model Worker accepts a usage call carrying the site's session cookie and refuses an anonymous call.
 * After sign-out, a live read closes when its session verdict expires and reconnecting is refused. Running
 * the same commands against Durable Objects and the in-memory host checks that their answers and refusals agree.
 *
 * The site's forwarding route serves the resulting view over HTTP and as a live read, refuses a read for the
 * wrong member, and rejects a cross-site call. This exercises the local stack's bindings, session configuration,
 * shared D1 database and Durable Objects. Browser rendering and deployed cookie behavior need separate checks.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodeSocket from "@effect/platform-node/NodeSocket"
import { describe } from "@effect/vitest"
import { assertSome, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Socket from "effect/socket/Socket"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Domain from "@alchemy.run/domain"
import * as Aggregate from "@alchemy.run/domain/Aggregate"
import * as Test from "@alchemy.run/test/Vitest"
import * as State from "alchemy/State"

import InventoryDev, { localStackState, withSeedOperator } from "@beep/infra/InventoryDev"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import { Founded } from "@inventory/access-domain/Organization/Organization.state"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as ActWithdrawn from "@inventory/catalog-domain/Import/events/ActWithdrawn.event"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import { suggestionPassMemory } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict, noOperator } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModel } from "@inventory/model-app/HostedModel"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"
import { saidPerCall } from "@inventory/model-app/TestBinding"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { DayUsedUp, NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { CommandFailed } from "../../cli/src/Cli.errors.ts"
import { SeedOperator } from "../../cli/src/commands/Seeds/Seed.schema.ts"
import { seedPeople } from "../../cli/src/commands/Seeds/SeedPeople.task.ts"
import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { $I } from "../../src/internal/identity.ts"
import type { UsageServerClient as UsageServerClientOf } from "../../src/server/Models.service.ts"
import { stage } from "../server/support/files.ts"
import { pressed } from "../server/support/press.ts"
import { beginUpload, finishUpload, sendChunk, upload } from "../server/support/upload.ts"
import { filesHolding, filesUnder } from "./filesUnder.ts"

// A personal stage: the dev stack's guard lets only `alchemy dev` (here, the harness's `dev: true`) start one.
const stageName = "dev_stacktest"
// Where the local runtime writes, whatever `dotAlchemy` says: under the folder vitest runs in, the app's (seen in the
// trial). Named from this file, since the harness does not keep the working folder a relative path is read from.
const dotAlchemy = `${import.meta.dirname}/../../.alchemy`
const runtimeData = `${dotAlchemy}/local`

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({
  providers: Cloudflare.providers().pipe(
    Layer.provideMerge(Layer.mergeAll(FetchHttpClient.layer, NodeFileSystem.layer))
  ),
  // The stack's own store: its `state` is the one a deploy uses, so the test reads the same records.
  state: localStackState,
  dev: true,
  stage: stageName
})

// What was under the runtime's folder before this run: only what the run adds is removed after it.
const before = beforeAll(filesUnder(runtimeData))
const seedEmail = "priya@example-works.test"
/** What a seeded organization's own record holds: the founding with its first admin, then the two people added. */
const seededEvents = 3
// The disposable stack starts without the persistent local fixture. Exercise the same operator
// founding and two admin sign-ins as a rehearsal before any test opens the site as a member.
const stack = beforeAll(
  Effect.gen(function* () {
    const outputs = yield* deploy(InventoryDev).pipe(withSeedOperator(seedEmail))
    const url = String(outputs.url)
    const { password } = yield* testAccountsAt(url)
    const operator = yield* SeedOperator.decodeEffect({ email: seedEmail, password })
    /** One run of the seed, with the sessions it opened: the operator's, then each founding admin's. */
    const seeding = Effect.gen(function* () {
      const opened = MutableRef.make(A.empty<string>())
      const keepingSignIns = HttpClient.tap((response) =>
        Effect.sync(() =>
          response.status === 200 && Str.endsWith(emailSignInPath)(response.request.url)
            ? MutableRef.update(opened, A.appendAll(O.toArray(sessionCookieOf(response.headers))))
            : opened
        )
      )
      yield* seedPeople({ site: { origin: url, access: O.none() }, operator, adminPassword: operator.password }).pipe(
        Effect.updateService(HttpClient.HttpClient, keepingSignIns)
      )
      const cookies = MutableRef.get(opened)
      deepStrictEqual(cookies.length, 3)
      const priya = yield* Effect.fromOption(A.get(cookies, 0))
      const dana = yield* Effect.fromOption(A.get(cookies, 1))
      const elena = yield* Effect.fromOption(A.get(cookies, 2))
      return { priya, dana, elena }
    })
    const first = yield* seeding
    const once = yield* Effect.forEach([first.dana, first.elena], (cookie) => seededOf({ url, cookie }), {
      concurrency: 2
    })
    const { priya, dana, elena } = yield* seeding
    const twice = yield* Effect.forEach([dana, elena], (cookie) => seededOf({ url, cookie }), {
      concurrency: 2
    })
    // Share four sessions across the suite: the second seeding's three and Marcus's. Only the two tests that sign out
    // need their own. With the first seeding's three that makes nine email sign-ins, under the limit of ten.
    const marcus = yield* signInAs(url, O.some("marcus@example-works.test"))
    return { url, dana, elena, priya, marcus, seededRuns: { once, twice } }
  }),
  { timeout: 240_000 }
)

afterAll(
  Effect.gen(function* () {
    yield* destroy(InventoryDev)
    const fs = yield* FileSystem.FileSystem
    const had = yield* before
    const now = yield* filesUnder(runtimeData)
    yield* Effect.forEach(
      A.filter(now, (path) => Str.includes("/d1/")(path) && !A.contains(had, path)),
      (path) => fs.remove(path),
      { concurrency: 1, discard: true }
    )
  }),
  { timeout: 120_000 }
)

class Offer extends S.Opaque<Offer, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal("SignedOut"),
    features: S.Struct({
      testAccounts: S.Struct({ password: S.String, accounts: S.Array(S.Struct({ email: S.String })) })
    })
  }).annotate({ description: "The sign-in offer sent by the app." })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Offer)
}

/** A rate limit carries a message even when there is no auth refusal code. */
class SignInRefusal extends S.Opaque<SignInRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "The reason the server refused sign-in" }))
  }).pipe($I.annotate("SignInRefusal", { description: "The stack's sign-in refusal" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(SignInRefusal)
}

class SignInSecret extends S.Opaque<SignInSecret, { readonly brand: unique symbol }>()(
  S.Struct({ attr: S.Struct({ text: S.Redacted(S.String) }) }).annotate({
    description: "The redacted sign-in secret persisted by the stack."
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(SignInSecret)
}

/** What the site says of a signed-in session: the member it acts as (ids only are read here). */
class Ready extends S.Opaque<Ready, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal("Ready"),
    actor: S.Struct({ id: MemberId, organizationId: OrganizationId })
  }).annotate({ description: "The signed-in member reported by the stack." })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Ready)
}

/** The model's Worker as the stack's state records it: the address `alchemy dev` serves it on. */
class ServedAt extends S.Opaque<ServedAt, { readonly brand: unique symbol }>()(
  S.Struct({ attr: S.Struct({ url: S.String }) }).annotate({
    description: "The persisted address where the app is served."
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ServedAt)
}

/** What the site says of a signed-in session, the member whole: what the in-memory run's session lookup reads. */
class ReadyMember extends S.Opaque<ReadyMember, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal("Ready"), actor: Member }).annotate({
    description: "The ready member returned by the session endpoint."
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ReadyMember)
}

/** Use the accounts and password offered by the disposable site to a signed-out visitor. */
const testAccountsAt = (url: string) =>
  HttpClient.get(`${url}/api/v1/identity/session`).pipe(
    Effect.flatMap((response) => response.json),
    Effect.flatMap(Offer.decodeUnknownEffect),
    Effect.map((offer) => offer.features.testAccounts)
  )

const emailSignInPath = "/api/auth/sign-in/email"

/** The session cookie an answered sign-in set, as the `cookie` header sends it back. */
const sessionCookieOf = (headers: Headers.Headers): O.Option<string> =>
  Headers.get(headers, "set-cookie").pipe(O.flatMap((header) => A.head(Str.split(";")(header))))

/**
 * A test account signed in on the site over HTTP, as the sign-in page does: the first the page offers, or the one with
 * `email`; the `cookie` header the browser sends back from then on.
 */
const signInAs: {
  (
    email: O.Option<string>
  ): (
    url: string
  ) => Effect.Effect<
    string,
    HttpClientError.HttpClientError | S.SchemaError | Cause.NoSuchElementError | CommandFailed,
    HttpClient.HttpClient
  >
  (
    url: string,
    email: O.Option<string>
  ): Effect.Effect<
    string,
    HttpClientError.HttpClientError | S.SchemaError | Cause.NoSuchElementError | CommandFailed,
    HttpClient.HttpClient
  >
} = dual(
  2,
  Effect.fnUntraced(function* (
    url: string,
    email: O.Option<string>
  ): Effect.fn.Return<
    string,
    HttpClientError.HttpClientError | S.SchemaError | Cause.NoSuchElementError | CommandFailed,
    HttpClient.HttpClient
  > {
    const http = yield* HttpClient.HttpClient
    const { accounts, password } = yield* testAccountsAt(url)
    const account = yield* email.pipe(
      O.match({
        onNone: () => A.head(accounts),
        onSome: (wanted) => A.findFirst(accounts, (one) => one.email === wanted)
      }),
      Effect.fromOption
    )
    const signedIn = yield* http.execute(
      HttpClientRequest.post(`${url}${emailSignInPath}`).pipe(
        HttpClientRequest.setHeader("origin", url),
        HttpClientRequest.bodyJsonUnsafe({ email: account.email, password })
      )
    )
    if (signedIn.status !== 200) {
      // Never include a session, password or cookie in a diagnostic.
      const refusal = yield* signedIn.json.pipe(
        Effect.flatMap(SignInRefusal.decodeUnknownEffect),
        Effect.map(({ message }) => message),
        Effect.orElseSucceed(() => "The response had no refusal message.")
      )
      return yield* CommandFailed.make({ message: `Stack sign-in failed (HTTP ${signedIn.status}). ${refusal}` })
    }
    return yield* sessionCookieOf(signedIn.headers).pipe(
      Effect.fromOption,
      Effect.mapError(() => CommandFailed.make({ message: "Stack sign-in returned HTTP 200 without a cookie." }))
    )
  })
)

/** The first test account signed in. */
const signIn = (url: string) => signInAs(url, O.none())

/** The member the session on `cookie` acts as, as the site says. */
const memberOf: {
  (
    cookie: string
  ): (
    url: string
  ) => Effect.Effect<Ready["actor"], HttpClientError.HttpClientError | S.SchemaError, HttpClient.HttpClient>
  (
    url: string,
    cookie: string
  ): Effect.Effect<Ready["actor"], HttpClientError.HttpClientError | S.SchemaError, HttpClient.HttpClient>
} = dual(
  2,
  Effect.fnUntraced(function* (
    url: string,
    cookie: string
  ): Effect.fn.Return<Ready["actor"], HttpClientError.HttpClientError | S.SchemaError, HttpClient.HttpClient> {
    const http = yield* HttpClient.HttpClient
    const response = yield* http.execute(
      HttpClientRequest.get(`${url}/api/v1/identity/session`).pipe(HttpClientRequest.setHeader("cookie", cookie))
    )
    const ready = yield* Effect.flatMap(response.json, Ready.decodeUnknownEffect)
    return ready.actor
  })
)

/** The address the model's Worker answers on under `alchemy dev`, read from the stack's state. */
const modelWorkerUrl = Effect.gen(function* () {
  const opening = yield* State.State
  const state = yield* opening
  const fqns = yield* state.list({ stack: "inventory", stage: stageName })
  const fqn = yield* Effect.fromOption(A.findFirst(fqns, (name) => Str.endsWith("ModelWorker")(name)))
  const persisted = yield* state.get({ stack: "inventory", stage: stageName, fqn })
  const served = yield* ServedAt.decodeUnknownEffect(persisted)
  return Str.replace(/\/$/, "")(served.attr.url)
})

/** The stream of an organization's own record, which every founding, join, role change and removal is written to. */
const recordStreamOf = (organizationId: string) =>
  Aggregate.streamOf(Organization.ref(OrganizationId.make(organizationId)))

/**
 * What the seed left of the organization `cookie`'s admin acts for: its record on the model's Worker, its people and
 * its activity. Each read asks for one event more than the seed records. The library takes a version past the
 * stream's last as the last, so a read waits for every event the stream holds, one the seed should not have added
 * among them.
 */
const seededOf = ({ url, cookie }: { readonly url: string; readonly cookie: string }) =>
  Effect.all(
    {
      admin: memberOf(url, cookie),
      server: Effect.flatMap(modelWorkerUrl, (model) =>
        AccessServerApi.clientHttp(`${model}${HostedModel.serverPath("access")}`)
      ),
      throughSite: AccessMemberApi.clientHttp(`${url}/api/model/access/member`)
    },
    { concurrency: 1 }
  ).pipe(
    Effect.flatMap(({ admin, server, throughSite }) => {
      const headers = { origin: url, cookie, [pageMemberHeader]: `${admin.id}/${admin.organizationId}` }
      const stream = recordStreamOf(admin.organizationId)
      const atLeast = { stream, version: seededEvents + 1 }
      return Effect.all(
        {
          organizationId: Effect.succeed(admin.organizationId),
          record: server.OrganizationRecord.snapshot(admin.organizationId, { atLeast }),
          people: throughSite.People({}, { headers, atLeast }),
          lines: throughSite.AuditTrail({ reader: O.none() }, { headers, atLeast })
        },
        { concurrency: 1 }
      )
    }),
    Effect.scoped
  )

/**
 * A WebSocket that sends `cookie` with its upgrade, as a browser sends the site's cookie with every request to its
 * origin: the library's live read sends no header of its own (`@alchemy.run/domain/src/Api.ts`, `protocolWebSocket`).
 */
const socketsWithCookie = Effect.fnUntraced(function* (
  cookie: string
): Effect.fn.Return<Socket.WebSocketConstructor["Service"], never, Scope.Scope> {
  return yield* socketsWith({ cookie })
})

/** A WebSocket that sends `headers` with its upgrade: the cookie, and the `Origin` a browser's page sends. */
const socketsWith = Effect.fnUntraced(function* (
  headers: Record<string, string>
): Effect.fn.Return<Socket.WebSocketConstructor["Service"], never, Scope.Scope> {
  const node = yield* Layer.build(NodeSocket.layerWebSocketConstructor)
  const open = Context.get(node, Socket.WebSocketConstructor)
  return Socket.WebSocketConstructor.of((address, options) =>
    open(address, P.isString(options) || A.isArray(options) ? { protocols: options, headers } : { ...options, headers })
  )
})

/**
 * The kernel's session lookup for the in-memory run, over the site's own session answer: who the cookie on a call's
 * headers acts as is what `GET /api/v1/identity/session` says for it, so the memory host judges a call by the same
 * sessions the model's Worker reads from D1. No cookie, or one the site knows nobody by, is refused with the sentence
 * to sign in, as the Worker's lookup refuses it. A member asked about is still in while the site said so.
 */
const sessionsOverSite = (url: string) => {
  const seen = MutableHashMap.empty<Member["id"], Member>()
  return Layer.effect(
    SessionLookup,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(function* (
        headers: Headers.Headers
      ): Effect.fn.Return<SessionVerdict, NotSignedIn> {
        const ready = yield* Effect.fromOption(Headers.get(headers, "cookie")).pipe(
          Effect.flatMap((cookie) =>
            http.execute(
              HttpClientRequest.get(`${url}/api/v1/identity/session`).pipe(
                HttpClientRequest.setHeader("cookie", cookie)
              )
            )
          ),
          Effect.flatMap((response) => response.json),
          Effect.flatMap(ReadyMember.decodeUnknownEffect),
          Effect.mapError(() => NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
        )
        MutableHashMap.set(seen, ready.actor.id, ready.actor)
        const at = yield* DateTime.now
        return SessionVerdict.judged({
          member: ready.actor,
          at,
          sessionEnds: O.none(),
          operator: false,
          impersonator: O.none()
        })
      })
      const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
        function* (asked): Effect.fn.Return<O.Option<Member>, never> {
          return yield* seen.pipe(
            MutableHashMap.get(asked.id),
            O.filter((member) => member.organizationId === asked.organizationId),
            Effect.succeed
          )
        }
      )
      const operatorOf: SessionLookupShape["operatorOf"] = noOperator
      return SessionLookup.of({ verdictOf, memberNow, operatorOf })
    })
  )
}

/** An answer as the two runs are compared: a receipt is "accepted" (its ids are the host's own), a refusal itself. */
const comparable = <A, E, R>(call: Effect.Effect<A, E, R>) =>
  Effect.match(call, { onFailure: (refusal) => refusal, onSuccess: () => "accepted" as const })

/** What a call was refused with, or what it answered, as a value a test compares. */
const answerOf = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<E | { readonly accepted: A }, never, R> =>
  Effect.match(call, { onFailure: (refusal) => refusal, onSuccess: (answer) => ({ accepted: answer }) })

test(
  "the seed run a second time records no event and leaves the same people and activity",
  Effect.gen(function* () {
    const { seededRuns } = yield* stack
    const { once, twice } = seededRuns
    // What the first run wrote, so that two empty answers cannot agree.
    deepStrictEqual(
      A.map(once, ({ organizationId, record, people }) => ({
        organizationId: `${organizationId}`,
        state: record.state,
        position: record.position,
        people: A.sort(
          A.map(people, (person) => `${person.memberId} ${person.role}`),
          Order.String
        )
      })),
      [
        {
          organizationId: "org_prairie",
          state: Founded.make({ admins: 1 }),
          position: { stream: recordStreamOf("org_prairie"), seq: seededEvents },
          people: ["mem_dana admin", "mem_marcus editor", "mem_priya viewer"]
        },
        {
          organizationId: "org_northline",
          state: Founded.make({ admins: 1 }),
          position: { stream: recordStreamOf("org_northline"), seq: seededEvents },
          people: ["mem_dana_northline viewer", "mem_elena admin", "mem_tom editor"]
        }
      ]
    )
    deepStrictEqual(twice, once)
  })
)

test(
  "a test account signs in over HTTP, imports items_clean.csv and reads 25 items back; the secret is in no file",
  Effect.gen(function* () {
    const { url, dana: sent } = yield* stack

    // The app's own client, as the page's: the cookie, and the origin a write from the page carries.
    const client = yield* HttpApiClient.make(Api, {
      baseUrl: url,
      transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders({ origin: url, cookie: sent }))
    })
    const table = yield* stage(new File([clean], "items_clean.csv"))
    const staged = yield* upload({ client, table })
    deepStrictEqual([staged.progress.rows, staged.progress.ready], [25, 25])
    const press = pressed(staged)
    yield* client.imports.commit({
      params: { id: staged.id },
      payload: ConfirmRequest.make(press)
    })
    // The confirm reached the model's Worker as the member whose cookie the page sent (host-18): recorded by them,
    // under the press's own id, with its items marked written.
    const me = yield* client.identity.me()
    const member = yield* CatalogMemberApi.clientHttp(`${url}/api/model/catalog/member`)
    const headers = { cookie: sent, origin: url }
    const completion = yield* member.ImportStatus.events(staged.id, { headers }).pipe(
      Stream.filter((entry) => P.hasProperty(entry, "event") && ItemsWritten.Event.is(entry.event)),
      Stream.runHead,
      Effect.timeout("30 seconds")
    )
    assertSome(
      O.map(completion, (entry) => (P.hasProperty(entry, "event") ? entry.event : entry)),
      ItemsWritten.Event.make({ plan: press.commandId, created: 25, updated: 0, skipped: [] })
    )
    // What the Items page counts, the model's `ItemFacets`, once its item rows have caught up with the write.
    const items = yield* member
      .ItemFacets({}, { headers, atLeast: [] })
      .pipe(
        Effect.repeat({ until: (read) => read.total === 25, schedule: Schedule.spaced("500 millis") }),
        Effect.timeout("30 seconds")
      )
    deepStrictEqual(items.total, 25)
    // The import's own page, read again until it gives its result, as the page does.
    const shown = yield* client.imports
      .get({ query: { row: [] }, params: { id: staged.id } })
      .pipe(
        Effect.repeat({ until: (view) => O.isSome(view.result), schedule: Schedule.spaced("500 millis") }),
        Effect.timeout("30 seconds")
      )
    assertSome(
      O.map(shown.result, (result) => result.created),
      25
    )
    const history = yield* member.ImportStatus.list(staged.id, { headers })
    deepStrictEqual(
      A.map(history.entries, ({ event }) => [event._tag, P.hasProperty(event, "by") ? event.by : undefined]),
      [
        ["ImportStaged", me.id],
        ["ImportConfirmed", me.id],
        ["ItemsWritten", undefined]
      ]
    )

    // The secret the stack minted, read from its state, is in no file under the runtime's folder.
    // The service is the effect that opens the store.
    const opening = yield* State.State
    const state = yield* opening
    const fqns = yield* state.list({ stack: "inventory", stage: stageName })
    const secretFqn = A.findFirst(fqns, (fqn) => Str.endsWith("SignInSecret")(fqn))
    assertSome(
      O.map(secretFqn, () => true),
      true
    )
    const persisted = yield* state.get({
      stack: "inventory",
      stage: stageName,
      fqn: O.match(secretFqn, { onNone: () => "", onSome: (fqn) => fqn })
    })
    const secret = yield* SignInSecret.decodeUnknownEffect(persisted)
    const text = Redacted.value(secret.attr.text)
    deepStrictEqual(text.length, 64)
    const written = yield* filesUnder(dotAlchemy)
    // The search reads the run's own database at least: a search of no file proves nothing.
    deepStrictEqual(
      A.some(written, (path) => Str.includes("/d1/")(path) && Str.endsWith(".sqlite")(path)),
      true
    )
    const holding = yield* filesHolding({ dir: dotAlchemy, text })
    deepStrictEqual(holding, [])
  }),
  { timeout: 180_000 }
)

/** The member's client of the catalog's model, over HTTP. */
type CatalogMember = Effect.Success<ReturnType<typeof CatalogMemberApi.clientHttp>>

/** What the race can end with besides its answer: a refusal it does not expect, or a copy that was taken. */
type RaceError =
  | S.SchemaError
  | Effect.Error<ReturnType<CatalogMember["WithdrawAct"]>>
  | Effect.Success<ReturnType<CatalogMember["DecideRow"]>>
  | Effect.Error<ReturnType<CatalogMember["ImportStatus"]["get"]>>
  | Effect.Error<ReturnType<CatalogMember["ImportStatus"]["list"]>>

/**
 * Sends choices and their own withdrawals at once to one import on its Durable Object, and holds what an Undo rests on.
 *
 * **Details**
 *
 * Whichever of a pair the runtime takes first, the import's history has the choice before its withdrawal or never, the
 * choice's own answer agrees with that history, and a copy sent afterwards is refused. A choice reads more records than
 * a withdrawal, so two sent together end the same way each time: some withdrawals leave a few reads later. Every row
 * chosen is ready as written, so the accepted cost changes no row's outcome. Answers what a later read has to wait for.
 */
const withdrawalsRaced = Effect.fnUntraced(function* ({
  member,
  headers,
  importId
}: {
  readonly member: CatalogMember
  readonly headers: Record<string, string>
  readonly importId: ImportId
}): Effect.fn.Return<ReadonlyArray<{ readonly stream: string; readonly version: number }>, RaceError> {
  const flags = yield* FlagsText.encodeEffect(RowDecision.fromFlags({ accepted: ["unitCost"] }))
  const pairs = A.map(A.range(2, 13), (row) => ({
    choice: {
      importId,
      row: RowId.make(`row-${row}`),
      step: `5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b${row + 10}`,
      sawGroup: 0,
      covered: false,
      asItReads: false,
      opening: 0,
      saw: 0,
      sawUndone: 0,
      flags,
      madeOn: 0,
      label: "Accept",
      redoes: O.none(),
      notice: ""
    },
    // How many reads the withdrawal lets pass before it leaves: none for a third of the pairs.
    readsBefore: row % 3
  }))
  const answers = yield* Effect.forEach(
    pairs,
    ({ choice, readsBefore }) =>
      Effect.all(
        {
          step: Effect.succeed(choice.step),
          chosen: Effect.result(member.DecideRow(choice, { headers })),
          withdrawal: member.ImportStatus.get(importId, { headers }).pipe(
            Effect.repeat({ times: readsBefore }),
            Effect.when(Effect.succeed(readsBefore > 0)),
            Effect.andThen(member.WithdrawAct({ importId, step: choice.step }, { headers }))
          )
        },
        { concurrency: "unbounded" }
      ),
    { concurrency: "unbounded" }
  )
  const copies = yield* Effect.forEach(pairs, ({ choice }) => Effect.flip(member.DecideRow(choice, { headers })), {
    concurrency: "unbounded"
  })
  assertTrue(A.every(copies, WithdrawnSince.is), "a copy sent after its withdrawal is refused as withdrawn")
  const atLeast = A.flatMap(answers, ({ withdrawal }) => withdrawal.commits)
  const { entries } = yield* member.ImportStatus.list(importId, { headers, atLeast })
  const events = A.map(entries, (entry) => entry.event)
  const recorded = A.map(answers, ({ step, chosen }) => ({
    step,
    told: Result.isSuccess(chosen),
    // The kinds this step was recorded as, in the import's own order.
    kinds: A.map(
      A.filter(events, (event) => (ActCounted.Event.is(event) || ActWithdrawn.Event.is(event)) && event.step === step),
      (event) => event._tag
    )
  }))
  deepStrictEqual(
    recorded,
    A.map(recorded, ({ step, told }) => ({
      step,
      told,
      kinds: told ? ["ActCounted", "ActWithdrawn"] : ["ActWithdrawn"]
    }))
  )
  const refused = A.getFailures(A.map(answers, ({ chosen }) => chosen))
  assertTrue(A.every(refused, WithdrawnSince.is), "a choice that lost the race is refused as withdrawn")
  return atLeast
})

test(
  "Usage answers one list of calls the same in memory and on Durable Objects, and the site forwards a page's reads to it",
  Effect.gen(function* () {
    // The second organization's admin uses up its day. Each run has its own Worker and usage records.
    const { url, elena: admin, priya: viewer, dana: editor } = yield* stack
    const model = yield* modelWorkerUrl
    const elena = yield* memberOf(url, admin)
    const dana = yield* memberOf(url, editor)
    const as = (cookie: string) => ({ headers: R.singleton("cookie", cookie) })

    // The one list: the second organization's forty and a forty-first, a viewer's suggestions' call, a call for an
    // organization the caller is not in, the first organization's next call, and one with no cookie.
    const calls = (server: UsageServerClientOf) =>
      Effect.all(
        [
          Effect.forEach(
            A.range(1, 40),
            () => Effect.result(server.TakeCall({ organizationId: elena.organizationId, purpose: "View" }, as(admin))),
            { concurrency: 1 }
          ),
          comparable(server.TakeCall({ organizationId: elena.organizationId, purpose: "View" }, as(admin))),
          comparable(server.TakeCall({ organizationId: dana.organizationId, purpose: "Suggest" }, as(viewer))),
          comparable(server.TakeCall({ organizationId: dana.organizationId, purpose: "View" }, as(admin))),
          comparable(server.TakeCall({ organizationId: dana.organizationId, purpose: "View" }, as(editor))),
          comparable(server.TakeCall({ organizationId: dana.organizationId, purpose: "View" }))
        ],
        { concurrency: 1 }
      )
    /** A run's answers as they are compared: the forty's receipts are each host's own ids, so only "accepted". */
    const compared = ([forty, ...rest]: Effect.Success<ReturnType<typeof calls>>) => [
      A.map(forty, Result.match({ onSuccess: () => "accepted" as const, onFailure: (refusal) => refusal })),
      ...rest
    ]

    // On Durable Objects, at the address `alchemy dev` gives the model's Worker.
    const onObjects = yield* UsageServerApi.clientHttp(`${model}${HostedModel.serverPath("usage")}`).pipe(
      Effect.flatMap(calls)
    )
    // In memory, on the model Worker's own composition (`modelsOn`), judged over the same sessions.
    const built = yield* Layer.build(
      modelsOn({
        platform: Domain.InMemory,
        sessions: sessionsOverSite(url),
        catalogStores: Layer.mergeAll(
          Layer.provideMerge(suggestionPassMemory, draftRowsMemory),
          Layer.provideMerge(HeldItemsMemory, itemRowsMemory),
          Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)
        ),
        accessStores: AccessModelStoresMemory,
        knowledgeStores: KnowledgeModelStoresMemory,
        receipts: processReceiptKey
      })
    )
    const hosted = Context.get(built, HostedModels)
    const inMemory = yield* UsageServerApi.clientInProcess.pipe(
      Effect.provideContext(hosted.usage),
      Effect.flatMap(calls)
    )
    deepStrictEqual(compared(inMemory), compared(onObjects))
    // And what the list holds: forty taken, then the day used up, the viewer's suggestions' call not permitted, the
    // other organization's allowance not found, the first organization's call taken, and nobody refused with the
    // sentence.
    const [forty, fortyFirst, viewerSuggest, elsewhere, firstsNext, nobody] = onObjects
    deepStrictEqual(A.every(forty, Result.isSuccess), true)
    deepStrictEqual(
      [DayUsedUp.is(fortyFirst), NotPermitted.is(viewerSuggest), AllowanceNotFound.is(elsewhere), firstsNext],
      [true, true, true, "accepted"]
    )
    deepStrictEqual(nobody, NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    const lastOf = (run: typeof onObjects) => A.takeRight(A.getSuccesses(run[0]), 1)

    // The site's forwarding route (host-04), as a page reaches it: the view read through `/api/model/usage/member`
    // with the cookie and the page's own origin, at least as new as the fortieth call, the same as the memory host's.
    const page = HttpClient.mapRequest(HttpClientRequest.setHeaders({ origin: url, "sec-fetch-site": "same-origin" }))
    const throughSite = yield* UsageMemberApi.clientHttp(`${url}/api/model/usage/member`).pipe(
      Effect.provideServiceEffect(HttpClient.HttpClient, HttpClient.HttpClient.pipe(Effect.service, Effect.map(page)))
    )
    const read = yield* throughSite.AllowanceToday.get(elena.organizationId, {
      ...as(admin),
      atLeast: lastOf(onObjects)
    })
    const readInMemory = yield* UsageMemberApi.clientInProcess.pipe(
      Effect.provideContext(hosted.usage),
      Effect.flatMap((reader) =>
        reader.AllowanceToday.get(elena.organizationId, { ...as(admin), atLeast: lastOf(inMemory) })
      )
    )
    deepStrictEqual(read?.taken, 40)
    deepStrictEqual(readInMemory?.taken, read?.taken)

    // A live read through the site, at the member's own address, with the cookie and the page's origin: it opens and
    // delivers the count. One at another member's address is refused by the model's session, as the page's member.
    const sockets = yield* socketsWith({ cookie: admin, origin: url })
    const withQuery = yield* UsageMemberApi.clientWebSocket(`${url}/api/model/usage/member?member=${elena.id}`).pipe(
      Effect.provideService(Socket.WebSocketConstructor, sockets)
    )
    const ordinaryRead = yield* withQuery.AllowanceToday.get(elena.organizationId, {
      ...as(admin),
      atLeast: lastOf(onObjects)
    })
    deepStrictEqual(ordinaryRead?.taken, 40)
    const watchedAt = (suffix: string) =>
      UsageMemberApi.clientWebSocket(`${url}/api/model/usage/member${suffix}`).pipe(
        Effect.provideService(Socket.WebSocketConstructor, sockets),
        Effect.flatMap((reader) => reader.AllowanceToday.watch(elena.organizationId).pipe(Stream.runHead)),
        Effect.timeout("30 seconds"),
        answerOf
      )
    for (const [own, other] of [
      [`?member=${elena.id}`, `?member=${dana.id}`],
      [`/${elena.id}`, `/${dana.id}`]
    ] as const) {
      const watched = yield* watchedAt(own)
      const delivered: unknown = P.hasProperty(watched, "accepted")
        ? O.map(watched.accepted, (snapshot) => snapshot.state?.taken)
        : watched
      deepStrictEqual(delivered, O.some(40))
      const forSomebodyElse = yield* watchedAt(other)
      deepStrictEqual(
        forSomebodyElse,
        NotSignedIn.make({
          detail: AccessReason.cases.AnotherMember.make({}),
          cause: "AnotherMember"
        })
      )
    }

    // From another site's page, the route refuses the call before anything is read or forwarded.
    const crossSite = yield* HttpClient.HttpClient.pipe(
      Effect.service,
      Effect.flatMap((http) =>
        http.execute(
          HttpClientRequest.post(`${url}/api/model/usage/member`).pipe(
            HttpClientRequest.setHeaders({
              cookie: admin,
              origin: "https://elsewhere.example",
              "sec-fetch-site": "cross-site"
            })
          )
        )
      )
    )
    deepStrictEqual(crossSite.status, 403)
  }).pipe(saidPerCall, Effect.scoped),
  { timeout: 180_000 }
)

test(
  "Catalog stages on Durable Objects and the site forwards the member's status read",
  Effect.gen(function* () {
    const { url, dana: cookie } = yield* stack
    const model = yield* modelWorkerUrl
    const actor = yield* memberOf(url, cookie)
    const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62")
    const columns = yield* ColumnsText.encodeEffect(
      fieldColumnsOf(A.map(fields, (field) => ColumnMatch.cases.None.make({ field })))
    )
    const server = yield* CatalogServerApi.clientHttp(`${model}${HostedModel.serverPath("catalog")}`)
    yield* server.BeginUpload(
      { uploadId: importId, rows: 3, pieces: 1 },
      { headers: R.singleton("cookie", cookie), consistency: "strong" }
    )
    const receipt = yield* server.StageImport(
      { importId, fileName: "catalog-host.csv", rows: 3, columns },
      { headers: R.singleton("cookie", cookie), consistency: "strong" }
    )

    const reader = yield* CatalogMemberApi.clientHttp(`${url}/api/model/catalog/member`)
    const afterStage = { headers: { cookie, origin: url }, atLeast: [receipt] }
    const read = yield* reader.ImportStatus.get(importId, afterStage)
    deepStrictEqual(read?.status, "Open")
    deepStrictEqual(read?.status === "Open" ? [read.organizationId, read.rows] : undefined, [actor.organizationId, 3])
    // MySteps checks the organization from the DraftRows projection in D1 before it reads the member's history.
    const history = yield* reader.MySteps({ importId }, afterStage)
    deepStrictEqual(history.entries, [])
  }).pipe(Effect.scoped),
  { timeout: 60_000 }
)

const retryFinishedUpload = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  | Effect.Error<typeof stack>
  | Effect.Error<typeof modelWorkerUrl>
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof beginUpload>>
  | Effect.Error<ReturnType<typeof sendChunk>>
  | Effect.Error<ReturnType<typeof finishUpload>>,
  Effect.Services<typeof stack> | Effect.Services<typeof modelWorkerUrl> | HttpClient.HttpClient | Scope.Scope
> {
  const { url, marcus: cookie } = yield* stack
  const headers = { origin: url, cookie }
  const client = yield* HttpApiClient.make(Api, {
    baseUrl: url,
    transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders(headers))
  })
  const actor = yield* client.identity.me().pipe(Effect.orDie)
  deepStrictEqual(actor.role, "editor")
  const table = yield* stage(new File([clean], "finish-retry.csv"))
  const { id, chunks } = yield* beginUpload({ client, table, key: O.none() })
  yield* Effect.forEach(chunks, (_, seq) => sendChunk({ client, id, chunks, seq }), { concurrency: 1, discard: true })
  const first = yield* finishUpload({ client, id })
  const retried = yield* finishUpload({ client, id })
  // The retry answers what the lost first answer said. How many of the 25 rows are Ready depends on what earlier
  // tests stored for this account (the first test confirms the same items), so the counts are compared, not fixed.
  deepStrictEqual([first.id, first.fileName, first.progress.rows], [id, table.fileName, 25])
  deepStrictEqual([retried.id, retried.fileName, retried.progress], [first.id, first.fileName, first.progress])
  const rows = yield* client.imports.table({ params: { id } }).pipe(Effect.orDie)
  deepStrictEqual(rows.rows, table.rows)
  const uploads = yield* client.activity.recent().pipe(Effect.orDie)
  deepStrictEqual(
    A.map(
      A.filter(uploads, (one) => one.action === "UploadedAFile" && Str.startsWith(table.fileName)(one.detail)),
      (one) => [one.actorId, one.actorName, one.detail]
    ),
    [[actor.id, actor.name, "finish-retry.csv: 25 rows staged, nothing imported yet"]]
  )
  // Inspect the other end of MODEL so a site falling back to its own memory cannot pass.
  const onWorker = yield* CatalogMemberApi.clientHttp(`${yield* modelWorkerUrl}${HostedModel.memberPath("catalog")}`)
  const history = yield* onWorker.ImportStatus.list(id, { headers }).pipe(Effect.orDie)
  deepStrictEqual(
    A.map(history.entries, ({ event, envelope }) => ({
      tag: event._tag,
      commandId: envelope.commandId,
      by: P.hasProperty(event, "by") ? event.by : undefined
    })),
    [{ tag: "ImportStaged", commandId: id, by: actor.id }]
  )
}, Effect.scoped)

test(
  "an editor can retry a finished upload across both Workers after the first answer is lost",
  retryFinishedUpload(),
  {
    timeout: 60_000
  }
)

test(
  "the model's Worker takes a call as the member whose cookie it is sent with, and refuses one sent with none",
  Effect.gen(function* () {
    const { url, dana: cookie } = yield* stack
    const model = yield* modelWorkerUrl
    const member = yield* memberOf(url, cookie)
    const withCookie = { headers: R.singleton("cookie", cookie) }
    const server = yield* UsageServerApi.clientHttp(`${model}${HostedModel.serverPath("usage")}`)
    const reader = yield* UsageMemberApi.clientHttp(`${model}${HostedModel.memberPath("usage")}/${member.id}`)

    // Decided as the member the cookie names: their organization's count goes up by the call.
    const before = yield* reader.AllowanceToday.get(member.organizationId, { ...withCookie, atLeast: [] })
    const taken = yield* server.TakeCall({ organizationId: member.organizationId, purpose: "View" }, withCookie)
    const after = yield* reader.AllowanceToday.get(member.organizationId, { ...withCookie, atLeast: [taken] })
    deepStrictEqual(
      O.map(O.fromNullOr(after), (count) => count.taken),
      O.fromNullOr(before).pipe(O.match({ onNone: () => 1, onSome: (count) => count.taken + 1 }), O.some)
    )
    // The organization comes from the session, never from the payload: another one is not found.
    const elsewhere = yield* server
      .TakeCall({ organizationId: OrganizationId.make(`${member.organizationId}-other`), purpose: "View" }, withCookie)
      .pipe(answerOf)
    deepStrictEqual(AllowanceNotFound.is(elsewhere), true)

    // No cookie: refused with the sentence to sign in, and nothing is taken.
    const signedOut = yield* server.TakeCall({ organizationId: member.organizationId, purpose: "View" }).pipe(answerOf)
    deepStrictEqual(signedOut, NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    const unchanged = yield* reader.AllowanceToday.get(member.organizationId, { ...withCookie, atLeast: [] })
    deepStrictEqual(unchanged?.taken, after?.taken)
  }).pipe(saidPerCall, Effect.scoped),
  { timeout: 60_000 }
)

type StagingClient = Effect.Success<ReturnType<typeof CatalogServerApi.clientHttp>>

/** Stage an import and leave the member watching it, with no further writes to that import. */
const quietCatalogWatch = Effect.fnUntraced(function* ({
  url,
  cookie,
  importId
}: {
  readonly url: string
  readonly cookie: string
  readonly importId: ImportId
}): Effect.fn.Return<
  {
    readonly delivered: Queue.Queue<boolean>
    readonly watching: Fiber.Fiber<unknown>
    readonly member: Ready["actor"]
  },
  | Effect.Error<typeof modelWorkerUrl>
  | HttpClientError.HttpClientError
  | S.SchemaError
  | Effect.Error<ReturnType<StagingClient["BeginUpload" | "StageImport"]>>,
  Effect.Services<typeof modelWorkerUrl> | HttpClient.HttpClient | Scope.Scope
> {
  const model = yield* modelWorkerUrl
  const member = yield* memberOf(url, cookie)
  const columns = yield* ColumnsText.encodeEffect(
    fieldColumnsOf(A.map(fields, (field) => ColumnMatch.cases.None.make({ field })))
  )
  const server = yield* CatalogServerApi.clientHttp(`${model}${HostedModel.serverPath("catalog")}`)
  yield* server.BeginUpload(
    { uploadId: importId, rows: 3, pieces: 1 },
    { headers: R.singleton("cookie", cookie), consistency: "strong" }
  )
  yield* server.StageImport(
    { importId, fileName: "watch-catalog.csv", rows: 3, columns },
    { headers: R.singleton("cookie", cookie), consistency: "strong" }
  )

  const sockets = yield* socketsWith({ cookie, origin: url })
  const reader = yield* CatalogMemberApi.clientWebSocket(`${url}/api/model/catalog/member/${member.id}`).pipe(
    Effect.provideService(Socket.WebSocketConstructor, sockets)
  )
  const delivered = yield* Queue.unbounded<boolean>()
  const watching = yield* reader.ImportStatus.watch(importId).pipe(
    Stream.runForEach(({ state }) => Queue.offer(delivered, state?.status === "Open")),
    answerOf,
    Effect.forkScoped
  )
  const opened = yield* Queue.take(delivered)
  deepStrictEqual(opened, true)
  return { delivered, watching, member }
})

test(
  "Access refuses a role change without a cookie and shows the admin's change on the model Worker at its receipt",
  Effect.gen(function* () {
    const { url, elena: cookie } = yield* stack
    const admin = yield* memberOf(url, cookie)
    const page = { origin: url, [pageMemberHeader]: `${admin.id}/${admin.organizationId}` }
    const headers = { ...page, cookie }
    const throughSite = yield* AccessMemberApi.clientHttp(`${url}/api/model/access/member`)
    const command = ChangeRole.Command.make({
      organizationId: admin.organizationId,
      memberId: MemberId.make("mem_tom"),
      by: admin.id,
      role: "viewer"
    })
    const refused = yield* throughSite.ChangeRole(command, { headers: page }).pipe(answerOf)
    deepStrictEqual(refused, NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    const targetRole = (people: ReadonlyArray<Person>) =>
      A.findFirst(people, (person) => (person.memberId === command.memberId ? O.some(person.role) : O.none()))
    const beforeChange = yield* throughSite.People({}, { headers })
    deepStrictEqual(targetRole(beforeChange), O.some("editor"))

    const receipt = yield* throughSite.ChangeRole(command, { headers })
    assertTrue(A.isReadonlyArrayNonEmpty(receipt.commits), "expected a role change receipt")
    // Read at the other end of MODEL. A site using its own memory host cannot supply a receipt for this Worker.
    const onWorker = yield* AccessMemberApi.clientHttp(`${yield* modelWorkerUrl}${HostedModel.memberPath("access")}`)
    const people = yield* onWorker.People({}, { headers, atLeast: receipt.commits })
    deepStrictEqual(targetRole(people), O.some("viewer"))
  }).pipe(Effect.scoped),
  { timeout: 120_000 }
)

// Three tests wait over a minute for a session verdict to run out, so they wait side by side, and the longest test of
// the rest does its work meanwhile. That one has the second organization to itself: the three act in the first alone.
describe.concurrent("beside each other", () => {
  test(
    "items_messy.csv confirms the reviewed rows and the event, Result and stored items agree",
    Effect.gen(function* () {
      // The clean sample belongs to the first organization. Review this file in the second.
      const { url, elena: cookie } = yield* stack
      const headers = { origin: url, cookie }
      const client = yield* HttpApiClient.make(Api, {
        baseUrl: url,
        transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders(headers))
      })
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table })
      deepStrictEqual(staged.progress.rows, 200)
      const params = { id: staged.id }
      // The decisions go as the Review step sends them, through the model's acts: the old save writes the site's
      // store alone, and the model would then confirm a different set of rows.
      const member = yield* CatalogMemberApi.clientHttp(`${url}/api/model/catalog/member`)
      const decided = yield* Effect.forEach(
        [
          { row: "row-55", step: "accept-55", decision: RowDecision.fromFlags({ accepted: ["unitCost"] }) },
          { row: "row-18", step: "revert-18", decision: RowDecision.fromFlags({ reverted: ["uom"] }) }
        ],
        (act) =>
          Effect.flatMap(FlagsText.encodeEffect(act.decision), (flags) =>
            member.DecideRow(
              {
                importId: staged.id,
                row: RowId.make(act.row),
                step: act.step,
                sawGroup: 0,
                covered: false,
                asItReads: false,
                opening: 0,
                saw: 0,
                sawUndone: 0,
                flags,
                madeOn: 0,
                label: act.step,
                redoes: O.none(),
                notice: ""
              },
              { headers }
            )
          ),
        { concurrency: 1 }
      )
      const last = yield* Effect.fromOption(A.last(decided))
      const row = Aggregate.streamOf(Row.ref(`${staged.id}/row-18`))
      assertTrue(
        A.some(last.commits, (commit) => commit.stream === row && commit.version > 0),
        "missing the row change"
      )
      // A site running in memory can answer its own reads. Check the model Worker saw the same act.
      const onWorker = yield* CatalogMemberApi.clientHttp(
        `${yield* modelWorkerUrl}${HostedModel.memberPath("catalog")}`
      )
      const recorded = yield* onWorker.ImportStatus.list(staged.id, { headers, atLeast: last.commits })
      const acts = A.filter(
        A.map(recorded.entries, (entry) => entry.event),
        ActCounted.Event.is
      )
      deepStrictEqual(
        A.map(acts, (act) => act.step),
        ["accept-55", "revert-18"]
      )
      deepStrictEqual(
        O.map(A.last(acts), (act) => act.change),
        O.some(last.reply.change)
      )
      const raced = yield* withdrawalsRaced({ member, headers, importId: staged.id })
      yield* member.ImportReview({ importId: staged.id }, { headers, atLeast: raced })
      const reviewed = yield* client.imports.get({ params, query: { row: [] } })
      const press = pressed(reviewed)
      yield* client.imports.commit({
        params,
        payload: ConfirmRequest.make(press)
      })

      const completion = yield* member.ImportStatus.events(staged.id, { headers }).pipe(
        Stream.filter((entry) => P.hasProperty(entry, "event") && ItemsWritten.Event.is(entry.event)),
        Stream.runHead,
        Effect.timeout("30 seconds")
      )
      const written = yield* Effect.fromOption(completion)
      assertTrue(P.hasProperty(written, "event"), "expected ItemsWritten")
      deepStrictEqual(
        written.event,
        ItemsWritten.Event.make({ plan: press.commandId, created: 155, updated: 0, skipped: [] })
      )
      const history = yield* member.ImportStatus.list(staged.id, { headers })
      const event = yield* Effect.fromOption(
        A.findFirst(
          A.map(history.entries, (entry) => entry.event),
          ImportConfirmed.Event.is
        )
      )
      deepStrictEqual(event.plan, press.commandId)

      const atLeast = { stream: Aggregate.streamOf(Import.ref(staged.id)), version: written.envelope.seq }
      const counts = yield* member.ImportResultCounts({ importId: staged.id }, { headers, atLeast })
      assertTrue(ResultCounts.guards.Written(counts), `expected written counts, read ${counts.kind}`)
      deepStrictEqual(
        [counts.created, counts.updated, counts.already, counts.notImported],
        [event.created, event.updated, event.already, event.notImported]
      )
      deepStrictEqual(
        [counts.created, counts.updated, counts.already, counts.notImported, counts.takenBack, counts.rows],
        [155, 0, 0, 45, 0, 200]
      )

      // The Items page's table, the model's `ItemsPage`, asked once its item rows have caught up with the write.
      const pageOf = (page: number) =>
        member.ItemsPage(
          ItemQuery.make({ page, perPage: 50, sorting: [], filters: [], joinOperator: "and", search: "" }),
          { headers, atLeast: [] }
        )
      const first = yield* pageOf(1).pipe(
        Effect.repeat({ until: (read) => read.total === counts.created, schedule: Schedule.spaced("500 millis") }),
        Effect.timeout("30 seconds")
      )
      deepStrictEqual(first.pageCount, 4)
      const rest = yield* Effect.forEach(A.range(2, first.pageCount), pageOf, { concurrency: 1 })
      const skus = A.flatMap([first, ...rest], (page) => A.map(page.data, (item) => item.sku))
      deepStrictEqual([skus.length, A.dedupe(skus).length], [counts.created, counts.created])
      deepStrictEqual(
        [A.some(skus, (sku) => sku === "CWB-5404"), A.some(skus, (sku) => sku === "LLA-3824")],
        [true, false]
      )
    }),
    { timeout: 180_000 }
  )

  // Each of the three watches a key of its own, and none ends a session another uses: a sign-out ends only the session
  // it is sent with, and only the last of the three signs its reader in as the member the admin removes.
  describe.concurrent("a live read whose session verdict runs out", () => {
    test(
      "a Catalog watch through the site rechecks its session at expiry and stops after sign-out",
      Effect.gen(function* () {
        const { url } = yield* stack
        const http = yield* HttpClient.HttpClient
        const cookie = yield* signInAs(url, O.some("dana@example-works.test"))
        const { watching, delivered } = yield* quietCatalogWatch({
          url,
          cookie,
          importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c64")
        })
        const signedOut = yield* http.execute(
          HttpClientRequest.post(`${url}/api/auth/sign-out`).pipe(
            HttpClientRequest.setHeaders({ origin: url, cookie }),
            HttpClientRequest.bodyJsonUnsafe({})
          )
        )
        deepStrictEqual(signedOut.status, 200)
        const ended = yield* Fiber.join(watching).pipe(Effect.timeout("90 seconds"))
        const further = yield* Queue.size(delivered)
        deepStrictEqual(further, 0)
        deepStrictEqual(ended, NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      }).pipe(Effect.scoped),
      { timeout: 120_000 }
    )

    test(
      "a watch opened with the cookie is closed after a sign-out with no change to its key, and its reconnect is refused NotSignedIn",
      Effect.gen(function* () {
        const { url } = yield* stack
        const model = yield* modelWorkerUrl
        const http = yield* HttpClient.HttpClient
        const cookie = yield* signIn(url)
        const member = yield* memberOf(url, cookie)
        const server = yield* UsageServerApi.clientHttp(`${model}${HostedModel.serverPath("usage")}`)
        yield* server.TakeCall(
          { organizationId: member.organizationId, purpose: "View" },
          { headers: R.singleton("cookie", cookie) }
        )
        const sockets = yield* socketsWithCookie(cookie)
        const reader = yield* UsageMemberApi.clientWebSocket(
          `${model}${HostedModel.memberPath("usage")}/${member.id}`
        ).pipe(Effect.provideService(Socket.WebSocketConstructor, sockets))
        const delivered = yield* Queue.unbounded<unknown>()
        const watching = yield* reader.AllowanceToday.watch(member.organizationId).pipe(
          Stream.runForEach((snapshot) => Queue.offer(delivered, snapshot)),
          answerOf,
          Effect.forkScoped
        )
        // Open and delivering: the count as it is now.
        yield* Queue.take(delivered)

        const signOut = yield* http.execute(
          HttpClientRequest.post(`${url}/api/auth/sign-out`).pipe(
            HttpClientRequest.setHeaders({ origin: url, cookie }),
            HttpClientRequest.bodyJsonUnsafe({})
          )
        )
        deepStrictEqual(signOut.status, 200)

        // Nothing changes the key: the read ends because its verdict ran out, and the read it reconnects is refused.
        const [waited, ended] = yield* Fiber.join(watching).pipe(Effect.timeout(Duration.seconds(90)), Effect.timed)
        deepStrictEqual(ended, NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
        // The verdict runs out a minute after the read opened. Under `alchemy dev` the object closed it about 70 s after
        // it opened in two local runs. Allow for that observed alarm delay when checking the elapsed time.
        deepStrictEqual(Duration.isLessThanOrEqualTo(waited, Duration.seconds(75)), true)
      }).pipe(saidPerCall, Effect.scoped),
      { timeout: 120_000 }
    )

    test(
      "a quiet Catalog watch ends at expiry when the admin removes its reader",
      Effect.gen(function* () {
        const { url, dana: cookie, marcus: readerCookie } = yield* stack
        const admin = yield* memberOf(url, cookie)
        const headers = { cookie, origin: url, [pageMemberHeader]: `${admin.id}/${admin.organizationId}` }
        const throughSite = yield* AccessMemberApi.clientHttp(`${url}/api/model/access/member`)
        const { watching, delivered, member } = yield* quietCatalogWatch({
          url,
          cookie: readerCookie,
          importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c65")
        })
        const command = RemoveMember.Command.make({
          organizationId: admin.organizationId,
          memberId: member.id,
          by: admin.id,
          userId: UserId.make("usr_marcus")
        })
        const receipt = yield* throughSite.RemoveMember(command, { headers })
        const remaining = yield* throughSite.People({}, { headers, atLeast: receipt.commits })
        deepStrictEqual(
          A.some(remaining, (person) => person.memberId === member.id),
          false
        )
        const ended = yield* Fiber.join(watching).pipe(Effect.timeout("90 seconds"))
        assertTrue(NotSignedIn.is(ended), "expected the removed reader's session to be refused")
        const further = yield* Queue.size(delivered)
        deepStrictEqual(further, 0)
      }).pipe(Effect.scoped),
      { timeout: 150_000 }
    )
  })
})
