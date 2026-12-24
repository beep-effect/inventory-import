/**
 * Live reads on the lightweight development server, over its real workerd: the models run in the site Worker's
 * memory, so a command arrives in another request than the one that holds a reader's socket. Two members follow one
 * import while both decide rows, and each receives every act. One leaves and the other goes on receiving. A read sent
 * without a session ends with its typed refusal.
 *
 * **Details**
 *
 * Only workerd shows these faults. It keeps a request's I/O to that request, and Node's `Response` takes no 101. An
 * open socket alone proves little here: a read can open, deliver its first value and receive nothing after it.
 *
 * @packageDocumentation
 */

import { URL, fileURLToPath } from "node:url"

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as NodeSocket from "@effect/platform-node/NodeSocket"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Socket from "effect/socket/Socket"

import * as Aggregate from "@alchemy.run/domain/Aggregate"
import { isCaughtUp } from "@alchemy.run/domain/Read"
import { createTestHarness } from "wrangler"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { App } from "../../cli/src/App.service.ts"
import { Journey } from "../../cli/src/commands/Journey/Journey.service.ts"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { $I } from "../../src/internal/identity.ts"
import { stage } from "./support/files.ts"
import { upload } from "./support/upload.ts"

const fixture = fileURLToPath(new URL("./fixtures/MemberSocketWorker.ts", import.meta.url))

/** The local test accounts' one password, which the development sign-in page offers. */
const password = "local-test-password"

/** An import nobody staged: a caller without a session is refused before it is looked for. */
const nobodysImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62")

/** Who the site says a signed-in session acts as: only the id is read here. */
class SignedIn extends S.Opaque<SignedIn, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal("Ready"), actor: S.Struct({ id: MemberId }) }).annotate({
    description: "The member a signed-in session acts as."
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(SignedIn)
}

/** One signed-in person: the member they act as, and the headers their page's requests carry. */
interface Person {
  readonly id: MemberId
  readonly headers: { readonly origin: string; readonly cookie: string }
}

/** The running development server, on an empty database of its own, with two members signed in. */
interface ServedShape {
  readonly origin: string
  readonly dana: Person
  readonly marcus: Person
}

/** Signs `email` in as the sign-in page does, and asks the site who that is. */
const signedInAs = Effect.fn("signedInAs")(function* (input: {
  readonly origin: string
  readonly email: string
}): Effect.fn.Return<
  Person,
  HttpClientError.HttpClientError | S.SchemaError | Cause.NoSuchElementError,
  HttpClient.HttpClient
> {
  const { origin, email } = input
  const http = yield* HttpClient.HttpClient
  const answer = yield* http.execute(
    HttpClientRequest.post(`${origin}/api/auth/sign-in/email`).pipe(
      HttpClientRequest.setHeader("origin", origin),
      HttpClientRequest.bodyJsonUnsafe({ email, password })
    )
  )
  expect(answer.status).toBe(200)
  const cookie = yield* Headers.get(answer.headers, "set-cookie").pipe(
    O.flatMap((header) => A.head(Str.split(";")(header))),
    Effect.fromOption
  )
  const headers = { origin, cookie }
  const session = yield* http.execute(
    HttpClientRequest.get(`${origin}/api/v1/identity/session`).pipe(HttpClientRequest.setHeaders(headers))
  )
  const { actor } = yield* Effect.flatMap(session.json, SignedIn.decodeUnknownEffect)
  return { id: actor.id, headers } satisfies Person
})

class Served extends Context.Service<Served, ServedShape>()($I.id("Served")) {
  static readonly layer = Layer.effect(
    Served,
    Effect.gen(function* () {
      const app = yield* App
      const journey = yield* Journey
      const fs = yield* FileSystem.FileSystem
      const state = yield* fs.makeTempDirectoryScoped({ prefix: "member-socket-" })
      const env = { INVENTORY_LOCAL_STATE: state }
      const migrated = yield* app.capture({
        command: "bun",
        args: [app.file("cli/src/bin.main.ts"), "db", "migrate"],
        env
      })
      expect(migrated.code, `${migrated.stdout}${migrated.stderr}`).toBe(0)
      const port = yield* journey.freePort
      yield* journey.served({ port, env })
      const origin: ServedShape["origin"] = `http://localhost:${port}`
      // The first request prepares every dependency and loads the Worker, which takes minutes on a busy machine.
      const http = yield* HttpClient.HttpClient
      yield* http.get(`${origin}/api/v1/identity/session`).pipe(
        Effect.map((answer) => answer.status === 200),
        Effect.repeat({ until: (ready) => ready, schedule: Schedule.spaced("500 millis") }),
        Effect.timeout("4 minutes")
      )
      const dana: ServedShape["dana"] = yield* signedInAs({ origin, email: "dana@example-works.test" })
      const marcus: ServedShape["marcus"] = yield* signedInAs({ origin, email: "marcus@example-works.test" })
      return Served.of({ origin, dana, marcus })
    })
  ).pipe(Layer.provide(Journey.layer), Layer.provide(App.layer), Layer.provide(NodeServices.layer))
}

/** The client a page reads the catalog's live reads with. */
type LiveReads = Effect.Success<ReturnType<typeof CatalogMemberApi.clientWebSocket>>

/** The next acts one person's page receives, by the step each was sent as. */
interface Following {
  readonly steps: (count: number) => Effect.Effect<ReadonlyArray<string>>
}

/** The catalog's live reads addressed to `id`, their sockets opened with `headers` as a browser opens its own. */
const liveReads = Effect.fn("liveReads")(function* (input: {
  readonly origin: string
  readonly id: MemberId
  readonly headers: Readonly<Record<string, string>>
}): Effect.fn.Return<LiveReads, never, Scope.Scope | HttpClient.HttpClient> {
  const { origin, id, headers } = input
  const node = yield* Layer.build(NodeSocket.layerWebSocketConstructor)
  const open = Context.get(node, Socket.WebSocketConstructor)
  const withHeaders = Socket.WebSocketConstructor.of((address, options) =>
    open(address, P.isString(options) || A.isArray(options) ? { protocols: options, headers } : { ...options, headers })
  )
  return yield* CatalogMemberApi.clientWebSocket(`${origin}/api/model/catalog/member?member=${id}`).pipe(
    Effect.provideService(Socket.WebSocketConstructor, withHeaders)
  )
})

/**
 * One person's page on an import: it follows the import's status and its acts. Ready once both have delivered what
 * they start with; `steps` then gives the next `count` acts it receives, by the step each was sent as.
 */
const following = Effect.fn("following")(function* (input: {
  readonly origin: string
  readonly person: Person
  readonly importId: ImportId
}): Effect.fn.Return<Following, never, Scope.Scope | HttpClient.HttpClient> {
  const { origin, person, importId } = input
  const reads = yield* liveReads({ origin, ...person })
  const opened = yield* Deferred.make<string>()
  const caughtUp = yield* Deferred.make<void>()
  const acts = yield* Queue.unbounded<string>()
  const statusReader = yield* reads.ImportStatus.watch(importId).pipe(
    Stream.runForEach(({ state }) => (P.isNotNull(state) ? Deferred.succeed(opened, state.status) : Effect.void)),
    Effect.forkScoped
  )
  const actsReader = yield* reads.ImportActs.events(importId).pipe(
    Stream.runForEach((frame) => {
      if (isCaughtUp(frame)) return Deferred.succeed(caughtUp, undefined)
      if (ActCounted.Event.is(frame.event)) return Queue.offer(acts, frame.event.step)
      return Effect.void
    }),
    Effect.forkScoped
  )
  // A refused or closed read cannot offer another frame. Surface its exit even if the other socket stays open.
  const ended = Effect.raceFirst(
    Fiber.join(statusReader).pipe(Effect.as("ImportStatus")),
    Fiber.join(actsReader).pipe(Effect.as("ImportActs"))
  ).pipe(Effect.flatMap((read) => Effect.die(Invariant.make({ message: `${person.id}'s ${read} closed early` }))))
  const waitingFor =
    (frame: string) =>
    <A>(take: Effect.Effect<A>) =>
      take.pipe(
        Effect.raceFirst(ended),
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () =>
            Effect.die(Invariant.make({ message: `${person.id} did not receive ${frame} within 20 seconds` }))
        }),
        Effect.orDie
      )
  const [first] = yield* Effect.all(
    [
      Deferred.await(opened).pipe(waitingFor("the initial ImportStatus")),
      Deferred.await(caughtUp).pipe(waitingFor("ImportActs caught up"))
    ],
    { concurrency: 2 }
  )
  expect(first).toBe("Open")
  const steps: Following["steps"] = (count) => Queue.takeN(acts, count).pipe(waitingFor(`${count} ActCounted events`))
  return { steps }
})

/** One row decided by a person, as their page sends it: a POST of its own. */
const decided = Effect.fn("decided")(function* (input: {
  readonly origin: string
  readonly person: Person
  readonly importId: ImportId
  readonly row: number
}): Effect.fn.Return<string, never, HttpClient.HttpClient | Scope.Scope> {
  const { origin, person, importId, row } = input
  const member = yield* CatalogMemberApi.clientHttp(`${origin}/api/model/catalog/member`)
  const flags = yield* FlagsText.encodeEffect(RowDecision.fromFlags({ accepted: ["unitCost"] })).pipe(Effect.orDie)
  const step = `accept-${row}`
  const receipt = yield* member
    .DecideRow(
      {
        importId,
        row: RowId.make(`row-${row}`),
        step,
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags,
        madeOn: 0,
        label: `Accept row ${row} cost`,
        redoes: O.none(),
        notice: ""
      },
      { headers: person.headers }
    )
    .pipe(Effect.orDie)
  // Staging is the first commit. A later commit on that same stream must reach DraftRows and both sockets.
  const stream = Aggregate.streamOf(Import.ref(importId))
  expect(
    A.some(receipt.commits, (commit) => commit.stream === stream && commit.version > 1),
    step
  ).toBe(true)
  return step
})

layer(Layer.merge(Served.layer.pipe(Layer.provide(FetchHttpClient.layer)), FetchHttpClient.layer), {
  timeout: "8 minutes",
  // The server is a process of its own, on the machine's clock.
  excludeTestServices: true
})("live reads of the models in the site Worker's memory", (it) => {
  it.effect(
    "every act one member takes reaches both, and one leaving stops nothing for the other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Served | HttpClient.HttpClient | Scope.Scope> {
      const { origin, dana, marcus } = yield* Served
      const client = yield* HttpApiClient.make(Api, {
        baseUrl: origin,
        transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders(dana.headers))
      })
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const { id: importId } = yield* upload({ client, table }).pipe(Effect.orDie)
      const danas = yield* following({ origin, person: dana, importId })
      const marcusLeaves = yield* Effect.flatMap(Effect.scope, Scope.fork)
      const marcuses = yield* following({ origin, person: marcus, importId }).pipe(Scope.provide(marcusLeaves))

      const sent = yield* Effect.forEach(
        A.makeBy(8, (at) => ({ person: at % 2 === 0 ? dana : marcus, row: 55 + at })),
        ({ person, row }) => decided({ origin, person, importId, row }),
        { concurrency: 1 }
      )
      const danasSteps = yield* danas.steps(sent.length)
      const marcusesSteps = yield* marcuses.steps(sent.length)
      expect(danasSteps).toEqual(sent)
      expect(marcusesSteps).toEqual(sent)

      yield* Scope.close(marcusLeaves, Exit.void)
      const last = yield* decided({ origin, person: marcus, importId, row: 70 })
      const after = yield* danas.steps(1)
      expect(after).toEqual([last])
    })
  )

  it.effect(
    "a read sent without a session ends with its typed refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Served | HttpClient.HttpClient | Scope.Scope> {
      const { origin, dana } = yield* Served
      const reads = yield* liveReads({ origin, id: dana.id, headers: { origin } })
      const refused = yield* reads.ImportStatus.watch(nobodysImport).pipe(
        Stream.runHead,
        Effect.flip,
        Effect.timeout("20 seconds"),
        Effect.orDie
      )
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}), cause: "NoSession" }))
    })
  )
})

// The development server's reads judge their member again only when a verdict is due, so its tests never wait there.
layer(FetchHttpClient.layer, { timeout: "2 minutes", excludeTestServices: true })(
  "a live read that waits before each push",
  (it) => {
    it.effect(
      "delivers every word other requests post, though each wait began with a request that has ended",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HttpClient.HttpClient | Scope.Scope> {
        const harness = yield* Effect.acquireRelease(
          Effect.sync(() =>
            createTestHarness({
              workers: [{ config: { name: "member-socket", main: fixture, compatibility_date: "2026-11-27" } }]
            })
          ),
          (running) => Effect.promise(() => running.close())
        )
        const { url } = yield* Effect.promise(() => harness.listen())
        const node = yield* Layer.build(NodeSocket.layerWebSocketConstructor)
        const socket = yield* Socket.makeWebSocket(Str.replace(/^http/, "ws")(url.href)).pipe(
          Effect.provideContext(node)
        )
        const received = yield* Queue.unbounded<string>()
        const { pull } = yield* Effect.orDie(socket.reader)
        yield* pull.pipe(
          Effect.flatMap((chunks) => Queue.offerAll(received, A.map(chunks, String))),
          Effect.forever,
          Effect.ignore,
          Effect.forkScoped
        )
        const http = yield* HttpClient.HttpClient
        const words = ["first", "second", "third"]
        yield* Effect.forEach(
          words,
          (word) => http.execute(HttpClientRequest.post(url).pipe(HttpClientRequest.bodyText(word))),
          { concurrency: 1, discard: true }
        ).pipe(Effect.orDie)
        const delivered = yield* Queue.takeN(received, words.length).pipe(Effect.timeout("10 seconds"), Effect.orDie)
        expect(delivered).toEqual(words)
      })
    )
  }
)
