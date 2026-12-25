/**
 * The allowance's gateway as the site's Worker composes it under `bun run beep infra dev` and deployed (usage-03): the gateway's
 * Layer (`ModelAllowanceOverUsage`) over the models reached by a binding (`Models.overBinding`), whose `fetch` is the
 * model Worker's own, in this process, on the memory host, behind the model Worker's own session over a lookup that
 * reads the cookie. What it holds: a take carries the person, the cookie and the page's member header of the request
 * being answered and nothing else of it, and is taken as that member; a take with no request to carry, or for a page
 * opened for somebody else, is not taken; the forty-first take of a day is used up, with the sentence a person reads;
 * a model Worker that cannot be reached, or answers with a fault, answers the take uncounted, and the staging's send to it
 * is the records not reached, for a write. What it does not hold:
 * the Durable Objects host and the service binding itself (the harness test beside the stack test).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestConsole from "effect/testing/TestConsole"

import * as Domain from "@alchemy.run/domain"

import { throwInTest } from "@beep/test-throw"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict, noOperator } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { addressedMemberHeader } from "@inventory/model-app/HostedModel"
import { modelsOn, modelsWorker, processReceiptKey } from "@inventory/model-app/Models"
import {
  ModelAllowanceGateway,
  uncountedSentence,
  usedUpSentence
} from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { taken, uncounted, usedUp } from "@inventory/usage-contract/Allowance/values/AllowanceAnswer.value"

import { modelRoutePrefix } from "../../src/api/Model.contract.ts"
import type { FoundingAccountsShape } from "../../src/server/FoundingAccounts.service.ts"
import { FoundingAccounts } from "../../src/server/FoundingAccounts.service.ts"
import { ModelRoute } from "../../src/server/Model.route.ts"
import type { ModelBinding } from "../../src/server/Models.service.ts"
import {
  ModelAllowanceOverUsage,
  Models,
  StageUploadOverCatalog,
  workerFailed
} from "../../src/server/Models.service.ts"
import { CatalogTwins, TestFetch, testOrigin } from "./support/app.ts"
import { answeredBy } from "./support/binding.ts"
import { recordingTracer } from "./support/spans.ts"

const ana = Member.make({
  id: MemberId.make("mem_ana"),
  name: "Ana Lima",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** The cookie a browser signed in as Ana sends. */
const anasCookie = "session=mem_ana"

/** What the model's session lookup was handed, call by call: the cookie and the page's member header, if any. */
interface Seen {
  readonly cookie: O.Option<string>
  readonly pageMember: O.Option<string>
  readonly others: ReadonlyArray<string>
}

/**
 * The model Worker's session lookup in this test: the cookie names Ana or nobody, and the page's member header can
 * only refuse, as the one session lookup does. It writes down what each call carried.
 */
const lookupSeeing = (seen: MutableRef.MutableRef<ReadonlyArray<Seen>>) =>
  Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
      function* (headers): Effect.fn.Return<SessionVerdict, NotSignedIn> {
        const cookie = Headers.get(headers, "cookie")
        const pageMember = Headers.get(headers, pageMemberHeader)
        const others = A.filter(["x-acting-as", "authorization"], (name) => O.isSome(Headers.get(headers, name)))
        MutableRef.update(seen, A.append({ cookie, pageMember, others }))
        if (!O.contains(cookie, anasCookie))
          return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
        if (O.exists(pageMember, (page) => page !== `${ana.id}/${ana.organizationId}`)) {
          return yield* NotSignedIn.make({
            detail: AccessReason.cases.AnotherMember.make({}),
            cause: "AnotherMember"
          })
        }
        return SessionVerdict.judged({
          member: ana,
          at: yield* DateTime.now,
          sessionEnds: O.none(),
          operator: false,
          impersonator: O.none()
        })
      }
    )
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
      function* (): Effect.fn.Return<O.Option<Member>, never> {
        return yield* Effect.succeedSome(ana)
      }
    )
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })

/** Hosts the same models and session lookup for both forwarding paths. */
const hostSeen = (seen: MutableRef.MutableRef<ReadonlyArray<Seen>>) =>
  modelsOn({
    platform: Domain.InMemory,
    sessions: lookupSeeing(seen),
    catalogStores: CatalogTwins,
    accessStores: AccessModelStoresMemory,
    knowledgeStores: KnowledgeModelStoresMemory,
    receipts: processReceiptKey
  })

/** The binding answered by the model Worker's own fetch. */
const bindingTo = Effect.fnUntraced(function* (
  seen: MutableRef.MutableRef<ReadonlyArray<Seen>>
): Effect.fn.Return<ModelBinding, never, Scope.Scope> {
  const hosted = yield* seen.pipe(hostSeen, Layer.build)
  const worker = yield* Effect.provideContext(modelsWorker, hosted)
  return answeredBy(worker.fetch)
})

/** A binding whose every fetch fails at once, as the platform's does when the Worker it names cannot be reached. */
const unreachable: ModelBinding = {
  fetch: () => throwInTest(new TypeError("Network connection lost."))
}

const captureLogs = Effect.gen(function* () {
  const lines: Array<string> = []
  const logging = yield* Layer.build(
    Logger.layer([
      Logger.map(Logger.formatJson, (line) => {
        lines.push(line)
      })
    ])
  )
  return { lines, logging }
})

/** The gateway's Layer over `binding`, as the site's Worker composes it. */
const gatewayOver = (binding: ModelBinding) =>
  Layer.build(ModelAllowanceOverUsage.pipe(Layer.provide(Models.overBinding(binding))))

/** A request the site's Worker is answering, from a browser signed in as Ana, with `headers` beside the cookie. */
const answering = (headers: Record<string, string>) =>
  Effect.provideService(
    HttpServerRequest.HttpServerRequest,
    HttpServerRequest.fromWeb(
      new Request("http://localhost/api/v1/assistant/view", {
        method: "POST",
        headers: { cookie: anasCookie, ...headers }
      })
    )
  )

/** One take for Ana's organization, as the table assistant asks it. */
const take = ModelAllowanceGateway.pipe(
  Effect.service,
  Effect.flatMap((gateway) => gateway.take("View")),
  Effect.provideService(CurrentActor, ana)
)

const noFounders = Layer.sync(FoundingAccounts, () => {
  const canFound: FoundingAccountsShape["canFound"] = () => Effect.succeed(false)
  const storedFounding: FoundingAccountsShape["storedFounding"] = () => Effect.succeedNone
  return FoundingAccounts.of({ canFound, storedFounding })
})

const accessRoute = `${testOrigin}${modelRoutePrefix}/access`
const sameOrigin = { origin: testOrigin, "sec-fetch-site": "same-origin" }
const accessHeaders = Headers.fromInput({
  ...sameOrigin,
  cookie: anasCookie,
  [pageMemberHeader]: `${ana.id}/${ana.organizationId}`
})

const siteClient = (site: TestFetch["Service"]) =>
  HttpClient.make((request) =>
    HttpClientRequest.toWeb(request).pipe(
      Effect.orDie,
      Effect.flatMap(site.handle),
      Effect.map((response) => HttpClientResponse.fromWeb(request, response))
    )
  )

it.effect(
  "the history address carries the session and hash to the private model route and refuses a cross-site read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const seen = MutableRef.make<ReadonlyArray<Seen>>([])
    const calls = MutableRef.make<ReadonlyArray<string>>([])
    const binding = answeredBy(
      Effect.gen(function* () {
        const { headers, url } = yield* HttpServerRequest.HttpServerRequest
        MutableRef.update(calls, A.append(url))
        expect(Headers.get(headers, "cookie")).toEqual(O.some(anasCookie))
        expect(Headers.get(headers, "authorization")).toEqual(O.none())
        expect(Headers.get(headers, "x-acting-as")).toEqual(O.none())
        return HttpServerResponse.empty({ status: 204 })
      })
    )
    const models = Models.overBinding(binding)
    const context = yield* Layer.build(
      TestFetch.layer(ModelRoute.pipe(Layer.provide(Layer.mergeAll(models, lookupSeeing(seen), noFounders))))
    )
    const site = Context.get(context, TestFetch)
    const query = "?commit=0123456789012345678901234567890123456789"
    const address = testOrigin + modelRoutePrefix + "/catalog/history" + query
    const headers = { ...sameOrigin, cookie: anasCookie, authorization: "Bearer operator", "x-acting-as": "ignored" }
    const own = yield* site.handle(new Request(address, { headers }))
    expect(own.status).toBe(204)
    const other = yield* site.handle(new Request(address, { headers: { ...headers, "sec-fetch-site": "cross-site" } }))
    expect(other.status).toBe(403)
    expect(MutableRef.get(calls)).toEqual(["/catalog/server/history" + query])
  }, Effect.scoped)
)

describe("Access through the site's model gateway", () => {
  it.effect.each([{ mode: "Binding" }, { mode: "InProcess" }] as const)(
    "serves only the member API with the page's session over $mode",
    Effect.fnUntraced(function* ({ mode }): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = MutableRef.make<ReadonlyArray<Seen>>([])
      const models = yield* mode === "Binding"
        ? bindingTo(seen).pipe(Effect.map(Models.overBinding))
        : Effect.succeed(Models.overHosted().pipe(Layer.provide(hostSeen(seen))))
      const context = yield* Layer.build(
        TestFetch.layer(ModelRoute.pipe(Layer.provide(Layer.mergeAll(models, lookupSeeing(seen), noFounders))))
      )
      const site = Context.get(context, TestFetch)
      const http = siteClient(site)
      const people = yield* AccessMemberApi.clientHttp(`${accessRoute}/member`).pipe(
        Effect.provideService(HttpClient.HttpClient, http)
      )
      const privateOnMember = yield* AccessServerApi.clientHttp(`${accessRoute}/member`).pipe(
        Effect.provideService(HttpClient.HttpClient, http)
      )

      const listed = yield* people.People({}, { headers: accessHeaders }).pipe(Effect.orDie)
      expect(listed).toEqual([])
      const wrongPage = Headers.set(accessHeaders, pageMemberHeader, "mem_marcus/org_prairie")
      const wrongCookie = Headers.set(accessHeaders, "cookie", "session=unknown")
      for (const headers of [wrongPage, wrongCookie]) {
        const refused = yield* people.People({}, { headers }).pipe(Effect.flip, Effect.orDie)
        expect(NotSignedIn.is(refused)).toBe(true)
      }
      // The member route serves no server command: the call fails or dies, and a success here would fail the test.
      yield* privateOnMember.OrganizationRecord.get(ana.organizationId, {
        headers: accessHeaders
      }).pipe(Effect.sandbox, Effect.flip, Effect.orDie)

      const privatePath = yield* site.handle(
        new Request(`${accessRoute}/server`, {
          method: "POST",
          headers: accessHeaders
        })
      )
      expect(privatePath.status).toBe(404)
      const otherSite = yield* site.handle(
        new Request(`${accessRoute}/member`, {
          method: "POST",
          headers: { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" }
        })
      )
      expect(otherSite.status).toBe(403)
      expect(seen.current).toHaveLength(3)
    }, Effect.scoped)
  )
})

describe("the allowance's gateway over the binding to the model's Worker", () => {
  it.effect(
    "carries the cookie and the page's member header of the request it answers, and nothing else of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = MutableRef.make<ReadonlyArray<Seen>>([])
      const binding = yield* bindingTo(seen)
      const gateway = yield* gatewayOver(binding)
      const answer = yield* take.pipe(
        answering({ [pageMemberHeader]: "mem_ana/org_prairie", "x-acting-as": "mem_dana", authorization: "Bearer x" }),
        Effect.provideContext(gateway)
      )
      expect([answer, seen.current]).toEqual([
        taken,
        [{ cookie: O.some(anasCookie), pageMember: O.some("mem_ana/org_prairie"), others: [] }]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "takes nothing for a page opened for somebody else, nor with no request to carry: each is a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = MutableRef.make<ReadonlyArray<Seen>>([])
      const binding = yield* bindingTo(seen)
      const gateway = yield* gatewayOver(binding)
      const elsewhere = yield* take.pipe(
        answering(R.singleton(pageMemberHeader, "mem_marcus/org_prairie")),
        Effect.provideContext(gateway),
        Effect.exit
      )
      const unasked = yield* take.pipe(Effect.provideContext(gateway), Effect.exit)
      // Both refused before anything was taken: the next take, carried properly, is the day's first and is taken.
      const after = yield* take.pipe(answering({}), Effect.provideContext(gateway))
      expect([Exit.hasDies(elsewhere), Exit.hasDies(unasked), after]).toEqual([true, true, taken])
      expect(A.map(seen.current, (one) => one.cookie)).toEqual([O.some(anasCookie), O.none(), O.some(anasCookie)])
    }, Effect.scoped)
  )

  it.effect(
    "answers the forty-first take of the day used up, with the sentence a person reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = MutableRef.make<ReadonlyArray<Seen>>([])
      const binding = yield* bindingTo(seen)
      const gateway = yield* gatewayOver(binding)
      const recording = recordingTracer()
      const answers = yield* Effect.forEach(
        A.makeBy(41, () => take),
        (one) => one.pipe(answering({}), Effect.provideContext(gateway)),
        { concurrency: 1 }
      ).pipe(Effect.withTracer(recording.tracer))
      expect([A.filter(answers, (one) => one === taken).length, A.last(answers)]).toEqual([
        40,
        O.some(usedUp(usedUpSentence))
      ])
      // Said once, on the take that was refused, with what the call was for.
      const lines = A.flatMap(recording.spans(), (span) =>
        A.map(span.events, ([words, , annotations]) => [words, annotations])
      )
      expect(lines).toMatchObject([["The day's AI calls are used up", { "app.ai.purpose": "view" }]])
    }, Effect.scoped)
  )

  it.effect.each([
    // A binding whose fetch fails before it answers, as one to a Worker that cannot be reached does.
    { said: "cannot be reached", binding: unreachable },
    { said: "answers 500", binding: answeredBy(HttpServerResponse.empty({ status: 500 }).pipe(Effect.succeed)) }
  ])(
    "answers uncounted when the binding $said, with the sentence a person reads, and logs it",
    Effect.fnUntraced(function* ({ binding }): Effect.fn.Return<void, never, Scope.Scope> {
      const gateway = yield* gatewayOver(binding)
      const answer = yield* take.pipe(answering({}), Effect.provideContext(gateway))
      const lines = yield* TestConsole.logLines
      expect(answer).toEqual(uncounted(uncountedSentence))
      expect(A.some(lines, (line) => line === "The day's AI calls could not be counted")).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "forwards both socket address forms on the canonical binding path with only the internal member assertion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = MutableRef.make<ReadonlyArray<{ readonly path: string; readonly member: O.Option<string> }>>([])
      const binding = answeredBy(
        Effect.gen(function* () {
          const { headers, url } = yield* HttpServerRequest.HttpServerRequest
          MutableRef.update(seen, A.append({ path: url, member: Headers.get(headers, addressedMemberHeader) }))
          return HttpServerResponse.empty({ status: 204 })
        })
      )
      const context = yield* Layer.build(Models.overBinding(binding))
      const models = Context.get(context, Models)
      const headers = R.singleton(addressedMemberHeader, "mem_supplied")
      const path = `http://localhost${modelRoutePrefix}/usage/member`
      const post = HttpServerRequest.fromWeb(new Request(`${path}?member=${ana.id}`, { method: "POST", headers }))
      yield* models.member({ model: "usage", request: post, addressedMember: O.none() })
      for (const suffix of [`/${ana.id}?read=fixture%2Bframe`, `?member=${ana.id}&read=fixture%2Bframe`]) {
        const upgrade = HttpServerRequest.fromWeb(
          new Request(`${path}${suffix}`, { headers: R.set(headers, "upgrade", "websocket") })
        )
        yield* models.member({ model: "usage", request: upgrade, addressedMember: O.some(ana.id) })
      }
      expect(MutableRef.get(seen)).toEqual([
        { path: "/usage/member", member: O.none() },
        { path: "/usage/member?read=fixture%2Bframe", member: O.some(ana.id) },
        { path: "/usage/member?read=fixture%2Bframe", member: O.some(ana.id) }
      ])
    }, Effect.scoped)
  )

  it.effect(
    "answers a failed model call with 502 and logs its tag without request values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const marker = "model-request-marker@example.test"
      const context = yield* Layer.build(
        Models.overBinding({
          fetch: () => throwInTest(new TypeError(`Network connection lost for ${marker}`))
        })
      )
      const models = Context.get(context, Models)
      const request = HttpServerRequest.fromWeb(
        new Request(`http://localhost${modelRoutePrefix}/usage/member`, {
          method: "POST",
          headers: R.singleton("cookie", anasCookie)
        })
      )
      const { lines, logging } = yield* captureLogs
      const answer = yield* models
        .member({ model: "usage", request, addressedMember: O.none() })
        .pipe(Effect.provideContext(logging))
      expect(answer.status).toBe(502)
      const logged = A.join(lines, "\n")
      expect(logged).toContain("The model's Worker did not answer over the binding")
      expect(logged).toContain('"error.type":"ModelsUnreachable"')
      expect(logged).not.toContain(marker)
      expect(logged).not.toContain(anasCookie)
    }, Effect.scoped)
  )

  it.effect(
    "distinguishes a session refusal at the model without logging the session details",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { lines, logging } = yield* captureLogs
      const refused = NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}), cause: "AnotherMember" })
      const exit = yield* workerFailed({ step: "UploadCommands.begun", during: "Write" })(refused).pipe(
        Effect.provideContext(logging),
        Effect.exit
      )
      expect(Exit.findErrorOption(exit)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
      const logged = A.join(lines, "\n")
      expect(logged).toContain('"app.step":"UploadCommands.begun"')
      expect(logged).toContain('"error.type":"NotSignedIn"')
      expect(logged).toContain("The model refused the session")
      expect(logged).not.toContain("AnotherMember")
    }, Effect.scoped)
  )

  const privateRow = "private-row@example.test"
  it.effect.each([
    {
      said: "loses the connection",
      binding: { fetch: () => throwInTest(new TypeError(`Network connection lost. ${privateRow}`)) },
      type: "TransportError",
      detail: "The binding lost its connection"
    },
    {
      said: "rejects another request's I/O",
      binding: {
        fetch: () => throwInTest(new Error(`Cannot perform I/O on behalf of a different request. ${privateRow}`))
      },
      type: "TransportError",
      detail: "The Worker rejected I/O from another request"
    },
    {
      said: "answers 500",
      binding: answeredBy(HttpServerResponse.empty({ status: 500 }).pipe(Effect.succeed)),
      type: "EmptyBodyError",
      detail: "The HTTP exchange failed"
    },
    {
      said: "answers with malformed RPC data",
      binding: answeredBy(HttpServerResponse.text(`${privateRow}\n`).pipe(Effect.succeed)),
      type: "RpcClientDefect",
      detail: "The RPC response could not be decoded"
    }
  ])(
    "refuses staging as a failed write when the binding $said and logs only the failure category and step",
    Effect.fnUntraced(function* ({ binding, type, detail }): Effect.fn.Return<void, never, Scope.Scope> {
      const context = yield* Layer.build(StageUploadOverCatalog.pipe(Layer.provide(Models.overBinding(binding))))
      const stageUpload = Context.get(context, StageUpload)
      const importId = ImportId.make("00000000-0000-4000-8000-000000000701")
      const { lines, logging } = yield* captureLogs
      const exit = yield* stageUpload
        .stage({
          upload: Upload.make({ id: importId, fileName: "items.csv", headJson: "{}", rowCount: 0, chunkCount: 0 }),
          table: StagedTable.make({
            fileName: "items.csv",
            kind: "Csv",
            sheet: O.none(),
            headerRowNumber: 1,
            columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })],
            notes: [],
            rows: []
          }),
          actor: ana
        })
        .pipe(answering({}), Effect.provideContext(logging), Effect.exit)
      expect(Exit.findErrorOption(exit)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
      const logged = A.join(lines, "\n")
      expect(logged).toContain(`The catalog model's Worker failed. ${detail}`)
      expect(logged).toContain(`"error.type":"${type}"`)
      expect(logged).toContain('"app.step":"StageUpload.stage"')
      expect(logged).not.toContain(privateRow)
      expect(logged).not.toContain(anasCookie)
      expect(logged).not.toContain("items.csv")
    }, Effect.scoped)
  )
})
