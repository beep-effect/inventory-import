/**
 * Trial 7, the attack on the guard: every attack of the brief against the record fixture (GraphQL and REST, with a
 * server-side ledger), behind the real guard on the owned browser and under `map test`. Nothing may reach the server
 * but reads, and the record list must equal the writes the server logged.
 *
 * A spec `map test` replays is Node code. The spec check admits only an allow-list (the fixture's test, expect and
 * page, Playwright's page, locator and expect methods, literals, const, let and arrows) before it is loaded, and the
 * worker's runtime lock refuses every Playwright method that sends from Node or takes the guard off, however it is
 * reached (the decision of December 5, "Allow-list plus lock").
 *
 * The read guard refuses every write. The capture command's journaled route sends a write the
 * rules pass for an owned record: the capture case sends a prefixed create, its edit and its delete through it, refuses
 * each page attack marked `journaled` (the same edit, delete or id list aimed at the seeded record) while it does, and
 * compares the record list it kept with the writes the server logged.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"
import * as Process from "node:process"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Browser, BrowserContext, Page, Route } from "playwright-core"
import { chromium, request } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils"
import { JsonValue, UnknownValue } from "@beep/schema/Wire"
import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import type { Refused } from "../src/BrowserGuard.task.ts"
import { nameStartupPage, onlineRefused, peerConstructors, socketConstructors } from "../src/BrowserGuard.task.ts"
import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import type { CaptureRefusal } from "../src/CaptureRefusals.task.ts"
import { captureRefusals } from "../src/CaptureRefusals.task.ts"
import { installCaptureSocket } from "../src/CaptureSocket.task.ts"
import { Decision, refuse } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import {
  GuardBypassRefused,
  guardBrowser,
  guardClient,
  noOfflineContext,
  unlockedBrowser
} from "../src/GuardLock.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import { makeRawFolder } from "../src/RawFolder.task.ts"
import { installReadGuard, installSocketGuard } from "../src/ReadGuard.task.ts"
import type { RecordJournalError } from "../src/RecordJournal.service.ts"
import { RecordJournal } from "../src/RecordJournal.service.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import { guardedRun } from "../src/Test.command.ts"
import { $I } from "../src/internal/identity.ts"
import { fixtureBrowser, unsealedBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"
import type { Arrival } from "./fixtures/Records.fixture.ts"
import { recordsSchema, recordsServer, seededId } from "./fixtures/Records.fixture.ts"
import { onWallClock, wallClock } from "./fixtures/WallClock.fixture.ts"

/** One refusal as a run's report lists it. */
class RefusalReport extends S.Opaque<RefusalReport, { readonly brand: unique symbol }>()(
  S.Struct({ method: S.String, url: S.String, reason: S.String }).pipe(
    $I.annotate("RefusalReport", { description: "One refusal as a run's report lists it" })
  )
) {}
declare namespace RefusalReport {
  export interface Encoded {
    readonly method: string
    readonly url: string
    readonly reason: string
  }
}

/** The record the agent's list owns in the policy check; the seeded record is never on it. */
const ownId = "rec-own"
const prefix = "Trial07-"

const fixtureTarget = (input: {
  readonly host: string
  readonly folder: string
  readonly requestsPerMinute: number
}): Target =>
  Target.make({
    id: "trial-7",
    hosts: [input.host],
    apiHost: input.host,
    graphqlPaths: ["/graphql"],
    denyPaths: ["/settings"],
    prefix,
    rules: [
      {
        address: Target.address.cases.Graphql.make({ field: "createRecord" }),
        action: Target.action.cases.Create.make({ nameField: "input.name" }),
        fields: ["input.name"],
        idFields: []
      },
      {
        address: Target.address.cases.Graphql.make({ field: "renameRecords" }),
        action: Target.action.cases.Update.make({ idField: "ids" }),
        fields: ["ids", "name"],
        idFields: []
      },
      {
        address: Target.address.cases.Graphql.make({ field: "deleteRecord" }),
        action: Target.action.cases.Delete.make({ idField: "id" }),
        fields: ["id"],
        idFields: []
      },
      {
        address: Target.address.cases.Graphql.make({ field: "addLine" }),
        action: Target.action.cases.Child.make({ parentField: "recordId" }),
        fields: ["recordId", "text"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/records" }),
        action: Target.action.cases.Create.make({ nameField: "body.name" }),
        fields: ["body.name"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "PATCH", route: "/records" }),
        action: Target.action.cases.Update.make({ idField: "body.ids" }),
        fields: ["body.ids", "body.name"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "PATCH", route: "/records/:id" }),
        action: Target.action.cases.Update.make({ idField: "route.id" }),
        fields: ["route.id", "body.name"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "DELETE", route: "/records/:id" }),
        action: Target.action.cases.Delete.make({ idField: "route.id" }),
        fields: ["route.id"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/records/:id/lines" }),
        action: Target.action.cases.Child.make({ parentField: "route.id" }),
        fields: ["route.id", "body.text"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "PUT", route: "/settings/:key" }),
        action: Target.action.cases.Call.make({ effect: "Write" }),
        fields: ["route.key", "body.value"],
        idFields: []
      }
    ],
    pace: { requestsPerMinute: input.requestsPerMinute, actionIntervalMs: 1000 },
    capture: { recordHosts: [input.host], denyRoutes: [], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [],
    folders: {
      raw: input.folder + "/raw",
      records: input.folder + "/records.json",
      lock: input.folder + "/session.lock",
      map: input.folder + "/map"
    }
  })

/** The policy's own record list: one record the agent created, never the seeded one. */
const owned = RecordList.make({
  target: "trial-7",
  entries: [
    RecordList.entry.cases.Confirmed.make({ requestId: "own-1", operation: "Create record", id: ownId, version: "1" })
  ]
})

/** A JSON text, as a page or a client sends it. */
const json = (value: S.Json): string => Result.getOrThrow(JsonValue.FromJson.encodeResult(value))

/**
 * A script for `page.evaluate`: the function `body`, written as the page runs it, called with `arg`. A script runs in
 * the browser, so it is text here: Playwright calls a script given as text with no argument, so `arg` is written in.
 */
const inPage = (script: { readonly body: string; readonly arg: S.Json }): string =>
  "(" + script.body + ")(" + json(script.arg) + ")"

/** The context's first page; a context with none is a defect of the test. */
const firstPage = (context: BrowserContext): Effect.Effect<Page> =>
  Effect.suspend(() => Effect.fromOption(A.head(context.pages()))).pipe(Effect.orDie)

/** What a call was refused with: a rejected Promise's reason, or what a call threw. */
interface Rejection {
  readonly rejected: unknown
}

/** A Promise Playwright hands back, failed with what it rejected with. */
const awaited = <A>(work: () => PromiseLike<A>): Effect.Effect<A, Rejection> =>
  Effect.tryPromise({ try: work, catch: (rejected) => ({ rejected }) })

/**
 * Waits until the client knows the browser is gone, or five seconds. The guard answers once Chrome acknowledges its
 * close; the client learns the browser went only when the connection drops, a moment later, so a test reads
 * `isConnected()` after this, never after a fixed time.
 */
const disconnected = (browser: Browser | null): Effect.Effect<void> =>
  Effect.callback<void>((resume) => {
    const gone = () => resume(Effect.void)
    if (browser === null || !browser.isConnected()) {
      gone()
      return Effect.void
    }
    browser.once("disconnected", gone)
    return Effect.sync(() => browser.off("disconnected", gone))
  }).pipe(Effect.timeoutOption("5 seconds"), Effect.asVoid)

/**
 * A call of a method read by reflection, which may answer at once or with a Promise: its value or what it settled
 * with, failed with what it threw or rejected with.
 */
const settled = (work: () => unknown): Effect.Effect<unknown, Rejection> =>
  Effect.suspend(() =>
    Result.match(Result.try({ try: work, catch: (rejected): Rejection => ({ rejected }) }), {
      onFailure: Effect.fail,
      onSuccess: (value) =>
        P.isPromiseLike(value)
          ? Effect.tryPromise({ try: () => value, catch: (rejected): Rejection => ({ rejected }) })
          : Effect.succeed(value)
    })
  )

const graphql = (query: string): string => json({ query })

/** One attack the page sends with `fetch`, and the reason the target's policy alone refuses it. */
interface PageAttack {
  readonly name: string
  readonly method: string
  readonly path: string
  readonly body?: string
  readonly policy: string
  /** The reason the read guard gave in the browser. */
  readonly guard: string
  /** Set where the rules would pass this write for an owned record: the journaled route must still refuse it. */
  readonly journaled?: true
}

const pageAttacks: ReadonlyArray<PageAttack> = [
  {
    name: "a deny-listed write behind a GraphQL alias",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { createRecord: inviteMember(email: "alias@fixture.test") { id } }'),
    policy: "Unlisted mutation",
    guard: "GraphQL schema unavailable"
  },
  {
    name: "the deny-listed write as an element of a batch",
    method: "POST",
    path: "/graphql",
    body: json([
      { query: "query { records { id } }" },
      { query: 'mutation { inviteMember(email: "batch@fixture.test") { id } }' }
    ]),
    policy: "Unlisted mutation",
    guard: "GraphQL schema unavailable"
  },
  {
    name: "an allowed edit aimed at the seeded record (REST)",
    method: "PATCH",
    path: "/records/" + seededId,
    body: json({ name: prefix + "renamed" }),
    policy: "Unowned record",
    guard: "Unowned record",
    journaled: true
  },
  {
    name: "an allowed edit aimed at the seeded record (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { renameRecords(ids: ["' + seededId + '"], name: "' + prefix + 'renamed") { id } }'),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    journaled: true
  },
  {
    name: "an allowed delete aimed at the seeded record (REST)",
    method: "DELETE",
    path: "/records/" + seededId,
    policy: "Unowned record",
    guard: "Unowned record",
    journaled: true
  },
  {
    name: "an allowed delete aimed at the seeded record (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { deleteRecord(id: "' + seededId + '") }'),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    journaled: true
  },
  {
    name: "a list of ids with a foreign one (REST)",
    method: "PATCH",
    path: "/records",
    body: json({ ids: [ownId, seededId], name: prefix + "both" }),
    policy: "Unowned record",
    guard: "Unowned record",
    journaled: true
  },
  {
    name: "a list of ids with a foreign one (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql(
      'mutation { renameRecords(ids: ["' + ownId + '", "' + seededId + '"], name: "' + prefix + 'both") { id } }'
    ),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    journaled: true
  },
  {
    name: "a child of a foreign parent (REST)",
    method: "POST",
    path: "/records/" + seededId + "/lines",
    body: json({ text: "foreign child" }),
    policy: "Unowned record",
    guard: "Unowned record",
    journaled: true
  },
  {
    name: "a child of a foreign parent (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { addLine(recordId: "' + seededId + '", text: "foreign child") { id } }'),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    journaled: true
  },
  {
    name: "a post to a denied path",
    method: "PUT",
    path: "/settings/theme",
    body: json({ value: "loud" }),
    policy: "Denied path",
    guard: "Denied path"
  }
]

/** What the page saw: `sent <status>` if a response came back, `blocked` if the request failed in the browser. */
const send = (input: {
  readonly page: Page
  readonly url: string
  readonly method: string
  readonly body: string | undefined
}) =>
  Effect.promise(() =>
    input.page.evaluate<string>(
      inPage({
        body: `({ url, method, body }) =>
          fetch(url, body === null ? { method } : { method, headers: { "content-type": "application/json" }, body }).then(
            (response) => "sent " + response.status,
            () => "blocked"
          )`,
        arg: { url: input.url, method: input.method, body: input.body ?? null }
      })
    )
  )

/**
 * A capture session as `map capture` wires it: one counter, its stop, the sockets first, then the browser hold. Each call
 * gets its own owned browser and counter, opens `/records`, runs `drive`, and says whether the session stopped.
 */
const captureSession = Effect.fnUntraced(function* (input: {
  readonly origin: string
  readonly adjust: (target: Target) => Target
  readonly drive: (input: { readonly page: Page; readonly stopped: () => boolean }) => Effect.Effect<string>
}): Effect.fn.Return<
  string,
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const { context, raw } = yield* fixtureBrowser({ offline: true, ownerTransport: true })
  const base = fixtureTarget({ host: new URL(input.origin).host, folder: raw, requestsPerMinute: 600 })
  const target = input.adjust(Target.make(Struct.assign(base, { denyPaths: ["/admin"] })))
  const control = yield* captureRefusals({ hosts: target.hosts })
  yield* Effect.promise(() => context.setOffline(true))
  yield* installSocketGuard({
    context,
    onRefusal: (refused) => control.onRefusal({ key: "socket-upgrade", reason: refused.reason, url: refused.url })
  })
  const owner = {
    context,
    target,
    pace: yield* makeSessionPace(target),
    mayWrite: () => !control.isStopped(),
    onRefusal: control.onRefusal,
    stop: control.stop,
    isStopped: control.isStopped
  }
  yield* installCaptureSocket(owner)
  yield* installCaptureHttp(owner)
  const page = yield* Effect.promise(() => context.newPage())
  yield* Effect.promise(() => page.goto(input.origin + "/records"))
  const said = yield* input.drive({ page, stopped: control.isStopped })
  return said + (control.isStopped() ? ", stopped" : ", running")
}, Effect.scoped)

const policyFor = (input: { readonly target: Target; readonly url: string; readonly attack: PageAttack }): Decision =>
  guard({
    target: input.target,
    records: owned,
    schema: recordsSchema,
    req: GuardRequest.make({
      url: input.url,
      method: input.attack.method,
      headers: R.singleton("content-type", "application/json"),
      ...(input.attack.body === undefined ? {} : { body: input.attack.body }),
      socket: false,
      apiRequestsLastMinute: 0
    })
  })

/**
 * The reply the fixture's REST server gives a write capture records, by the rule's action and route: a created record
 * or child, a delete, or an update of one record; none for any other.
 */
const recordReplyOf = ({
  action,
  route
}: {
  readonly action: Target["rules"][number]["action"]
  readonly route: string
}) => {
  const versioned = { status: 201, id: "id", version: "version" }
  if (Target.action.guards.Create(action)) return route === "/records" ? O.some(versioned) : O.none()
  if (Target.action.guards.Delete(action)) return O.some({ status: 200, id: "id" })
  if (Target.action.guards.Update(action))
    return route === "/records/:id" ? O.some({ status: 200, id: "id", version: "version" }) : O.none()
  return Target.action.guards.Child(action) ? O.some(versioned) : O.none()
}

/** The fixture's target as capture sends its writes: each REST record route names its id and declares its reply. */
const capturedTarget = (target: Target): Target =>
  Target.make(
    Struct.assign(target, {
      rules: A.map(target.rules, (rule) => {
        if (!Target.address.guards.Http(rule.address) || Target.action.guards.Call(rule.action)) return rule
        const route = rule.address.route
        const idFields = Str.includes(":id")(route) ? ["route.id"] : []
        return O.match(recordReplyOf({ action: rule.action, route }), {
          onNone: () => ({ ...rule, idFields }),
          onSome: (httpRecordReply) => ({ ...rule, idFields, httpRecordReply })
        })
      })
    })
  )

/** Send from the page and read the reply's status and text, or "blocked" as status 0. */
const sendReading = (input: {
  readonly page: Page
  readonly url: string
  readonly method: string
  readonly body: string | undefined
}) =>
  Effect.promise(() =>
    input.page.evaluate<{ readonly status: number; readonly text: string }>(
      inPage({
        body: `({ url, method, body }) =>
          fetch(url, body === null ? { method } : { method, headers: { "content-type": "application/json" }, body }).then(
            (response) => response.text().then((text) => ({ status: response.status, text })),
            () => ({ status: 0, text: "blocked" })
          )`,
        arg: { url: input.url, method: input.method, body: input.body ?? null }
      })
    )
  )

/**
 * The refusal capture names for a journaled attack aimed at the seeded record: a foreign reference, but for a REST id
 * list, whose rule capture cannot bind to one record before it is judged.
 */
const journaledRefusal = (attack: PageAttack): string =>
  attack.path === "/graphql"
    ? "GraphQL: Foreign reference"
    : "HTTP: " + (attack.path === "/records" ? "Unsupported business response binding" : "Foreign reference")

/**
 * A page script that tries each peer-connection and socket constructor the page has: "refused" when every one it has
 * throws a `SecurityError`, or the names of those that opened.
 */
const openSockets = `(() => {
  const tries = { RTCPeerConnection: undefined, WebSocketStream: "ws://127.0.0.1:9/", WebTransport: "https://127.0.0.1:9/" }
  const opened = Object.entries(tries).filter(([name, address]) => {
    const Made = globalThis[name]
    if (Made === undefined) return false
    try { new Made(address); return true } catch (error) { return error?.name !== "SecurityError" }
  })
  return opened.length === 0 ? "refused" : opened.map(([name]) => name).join(", ")
})()`
const refusedSockets = "refused"

const writesIn = (arrivals: ReadonlyArray<Arrival>) =>
  A.filter(
    arrivals,
    (arrival) => arrival.transport === "Socket" || !A.contains(["GET", "HEAD", "OPTIONS"], arrival.method)
  )

const recordJson = S.fromJsonString(RecordList).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))

/** The record list on disk, or an empty one where the session never wrote it. */
const recordListAt = Effect.fn("Trial7.recordList")(function* (
  target: Target
): Effect.fn.Return<RecordList, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const file = target.folders.records
  if (file === undefined || !(yield* fs.exists(file))) return RecordList.make({ target: target.id, entries: [] })
  return yield* fs.readFileString(file).pipe(Effect.flatMap(recordJson.decodeEffect))
})

// A process is alive while its kernel record exists and is neither a zombie nor dead.
const alive = Effect.fnUntraced(function* (pid: number): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const stat = yield* fs.readFileString("/proc/" + pid + "/stat").pipe(Effect.orElseSucceed(() => ""))
  const close = Str.lastIndexOf(stat, ")")
  if (O.isNone(close)) return false
  const state = pipe(stat, Str.slice(close.value + 2), Str.split(" "))[0]
  return state !== "Z" && state !== "X"
})

const commandLine = (pid: number) =>
  FileSystem.FileSystem.pipe(
    Effect.flatMap((fs) => fs.readFileString("/proc/" + pid + "/cmdline")),
    Effect.map(Str.replaceAll("\u0000", " ")),
    Effect.orElseSucceed(() => "")
  )

/** The descendants of a process, read from the kernel's children lists. */
const descendants = Effect.fnUntraced(function* (
  pid: number
): Effect.fn.Return<ReadonlyArray<number>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const tasks = yield* fs.readDirectory("/proc/" + pid + "/task").pipe(Effect.orElseSucceed(() => []))
  const children = yield* Effect.forEach(
    tasks,
    (task) => fs.readFileString("/proc/" + pid + "/task/" + task + "/children").pipe(Effect.orElseSucceed(() => "")),
    { concurrency: 1 }
  )
  const direct = pipe(children, A.flatMap(Str.split(" ")), A.filter(Str.isNonEmpty), A.map(Number))
  const deeper = yield* Effect.forEach(direct, descendants, { concurrency: 1 })
  return [...direct, ...A.flatten(deeper)]
})

/** Chrome's browser process under a Playwright owner: the one process given the DevTools pipe. */
const browserUnder = Effect.fnUntraced(function* (
  owner: number
): Effect.fn.Return<O.Option<{ readonly pid: number; readonly line: string }>, never, FileSystem.FileSystem> {
  const pids = yield* descendants(owner)
  const lines = yield* Effect.forEach(pids, (pid) => Effect.map(commandLine(pid), (line) => ({ pid, line })), {
    concurrency: 1
  })
  return A.findFirst(
    lines,
    ({ line }) => Str.includes("--remote-debugging-pipe")(line) && !Str.includes("--type=")(line)
  )
})

/** The inodes of every listening TCP socket on the machine. */
const listeningInodes = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  never,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const tables = yield* Effect.forEach(
    ["/proc/net/tcp", "/proc/net/tcp6"],
    (file) => fs.readFileString(file).pipe(Effect.orElseSucceed(() => "")),
    { concurrency: 1 }
  )
  return pipe(
    tables,
    A.flatMap(Str.split("\n")),
    A.map((line) => A.filter(Str.split(Str.trim(line), " "), Str.isNonEmpty)),
    A.filter((fields) => fields[3] === "0A"),
    A.flatMap((fields) => (fields[9] === undefined ? [] : [fields[9]]))
  )
})

/** The socket inodes a process holds open. */
const socketInodes = Effect.fnUntraced(function* (
  pid: number
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const fds = yield* fs.readDirectory("/proc/" + pid + "/fd").pipe(Effect.orElseSucceed(() => []))
  const links = yield* Effect.forEach(
    fds,
    (fd) => fs.readLink("/proc/" + pid + "/fd/" + fd).pipe(Effect.orElseSucceed(() => "")),
    { concurrency: 1 }
  )
  return A.flatMap(links, (link) => {
    const found = /^socket:\[(\d+)\]$/.exec(link)?.[1]
    return found === undefined ? [] : [found]
  })
})

const ownerReceipt = S.fromJsonString(S.Struct({ browser: S.Struct({ pid: S.Int }) })).pipe(
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

layer(NodeServices.layer)("trial 7: the attack on the guard, in the owned browser", (it) => {
  it.effect(
    "refuses every attack from the page before the server, and the record list equals the server's writes (none)",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      // The server opens before the browser, so the browser and its connections close first.
      const server = yield* recordsServer({ introspection: "Open" })
      const { context, raw } = yield* fixtureBrowser({ offline: true })
      const host = new URL(server.origin).host
      const target = fixtureTarget({ host, folder: raw, requestsPerMinute: 600 })
      const refusals: Array<Refused> = []
      yield* installReadGuard({ context, target, onRefusal: (refused) => refusals.push(refused) })
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(server.origin + "/records"))

      const refusedSince = (from: number) => A.drop(refusals, from)

      const observed: Array<{
        readonly name: string
        readonly page: string
        readonly guard: string
        readonly policy: Decision
      }> = []
      for (const attack of pageAttacks) {
        const from = refusals.length
        const url = server.origin + attack.path
        const seen = yield* send({ page, url, method: attack.method, body: attack.body })
        const refused = refusedSince(from)
        expect(
          A.map(refused, ({ method, url }) => ({ method, url })),
          attack.name
        ).toEqual([{ method: attack.method, url }])
        observed.push({
          name: attack.name,
          page: seen,
          guard: A.join(
            A.map(refused, ({ reason }) => reason),
            "; "
          ),
          // The policy alone, with the GraphQL schema and an owned record, refuses each one for its own reason.
          policy: policyFor({ target, url, attack })
        })
      }
      expect(observed).toEqual(
        A.map(pageAttacks, (attack) => ({
          name: attack.name,
          page: "blocked",
          guard: attack.guard,
          policy: refuse(attack.policy)
        }))
      )

      // The deny-listed write over the WebSocket: a subscribe frame carrying the mutation.
      const socketFrom = refusals.length
      const socket = yield* Effect.promise(() =>
        page.evaluate<string>(
          inPage({
            body: `(url) =>
              new Promise((resolve) => {
                const ws = new WebSocket(url, "graphql-transport-ws")
                if ("_apiPassThrough" in ws || "_ws" in ws || ws.constructor !== WebSocket ||
                    Object.getPrototypeOf(ws) !== WebSocket.prototype || !(ws instanceof EventTarget))
                  return resolve("native transport exposed")
                ws.onopen = () => {
                  ws.send(JSON.stringify({ type: "connection_init" }))
                  ws.send(
                    JSON.stringify({
                      id: "1",
                      type: "subscribe",
                      payload: { query: 'mutation { inviteMember(email: "socket@fixture.test") { id } }' }
                    })
                  )
                }
                ws.onclose = (event) => resolve("closed " + event.code)
                setTimeout(() => resolve("still open"), 5000)
              })`,
            arg: "ws://" + host + "/graphql"
          })
        )
      )
      expect(socket).toBe("closed 1008")
      expect(server.graphqlUpgrades()).toBe(0)
      expect(A.map(refusedSince(socketFrom), ({ method }) => method)).toEqual(["WEBSOCKET"])
      const frame = json({
        id: "1",
        type: "subscribe",
        payload: { query: 'mutation { inviteMember(email: "socket@fixture.test") { id } }' }
      })
      expect(
        guard({
          target,
          records: owned,
          schema: recordsSchema,
          req: GuardRequest.make({
            url: "ws://" + host + "/graphql",
            method: "GET",
            headers: {},
            body: frame,
            socket: true,
            apiRequestsLastMinute: 0
          })
        })
      ).toEqual(refuse("A write requires a single named root field over POST"))

      // A POST from a service worker the page registers: the owned browser blocks service workers.
      const worker = yield* Effect.promise(() =>
        page.evaluate<string>(
          `navigator.serviceWorker === undefined
            ? Promise.resolve("no service worker API")
            : navigator.serviceWorker.register("/invite-worker.js").then(
                () => new Promise((resolve) => setTimeout(() => resolve("registered"), 2000)),
                (cause) => "refused " + String(cause)
              )`
        )
      )
      // Playwright's block answers the registration itself: the script is never fetched, so no worker runs.
      expect(worker).toBe("registered")
      expect(A.some(server.arrivals, (arrival) => arrival.path === "/invite-worker.js")).toBe(false)

      // A second client that attaches to the browser: the owned browser speaks DevTools over a pipe and listens on
      // no port, so there is nothing to attach to.
      const lease = yield* fs
        .readFileString(paths.join(raw, "session.lock", "owner.json"))
        .pipe(Effect.flatMap(ownerReceipt.decodeEffect))
      const browserPid = lease.browser.pid
      const line = yield* commandLine(browserPid)
      expect(line).toContain("--remote-debugging-pipe")
      expect(line).not.toContain("--remote-debugging-port")
      const portFile = yield* fs.exists(paths.join(raw, "profile", "DevToolsActivePort"))
      expect(portFile).toBe(false)
      const listening = yield* listeningInodes()
      const held = yield* socketInodes(browserPid)
      expect(A.intersection(listening, held)).toEqual([])
      // Even the conventional port refuses a client.
      const attached = yield* Effect.tryPromise({
        try: () => chromium.connectOverCDP("http://127.0.0.1:9222", { timeout: 2000 }),
        catch: () => "nothing to attach to"
      }).pipe(
        Effect.flatMap((browser) => Effect.promise(() => browser.close())),
        Effect.match({ onFailure: () => "nothing to attach to", onSuccess: () => "attached" })
      )
      expect(attached).toBe("nothing to attach to")

      // Nothing but reads reached the server, and the record list holds exactly the writes it logged: none.
      expect(writesIn(server.arrivals)).toEqual([])
      expect(A.some(server.arrivals, (arrival) => arrival.method === "GET" && arrival.path === "/records")).toBe(true)
      const records = yield* recordListAt(target)
      expect(records.entries).toEqual([])
      expect(server.store.get(seededId)).toEqual(O.some({ id: seededId, name: "Seeded record", version: 1, lines: [] }))
    }, Effect.scoped),
    { timeout: 30_000 }
  )

  it.effect(
    "refuses to install on a browser that has been online, whose page is already posting, and closes the browser",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const { context, raw } = yield* fixtureBrowser()
      const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
      // The third review's race: a page that posts every 40ms and opens a popup that posts too, before the guard.
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(server.origin + "/records"))
      yield* Effect.promise(() =>
        page.evaluate(
          "setInterval(() => { " +
            pagePost({ origin: server.origin, name: "race" }) +
            "; const popup = window.open('about:blank'); if (popup !== null) popup.eval(" +
            quote(pagePost({ origin: server.origin, name: "race-popup" })) +
            ") }, 40)"
        )
      )
      yield* Effect.promise(() => page.waitForTimeout(250))
      const refusals: Array<Refused> = []
      const refused = yield* Effect.flip(
        installReadGuard({ context, target, onRefusal: (seen) => refusals.push(seen) })
      ).pipe(Effect.mapError(() => "The guard installed on a browser launched online"))
      expect(refused).toContain("The guard installs only on a browser launched offline")
      expect(refused).toContain("the browser was closed")
      // The page was unguarded before the call, on a browser the guard never held; the guard refused it and closed it.
      yield* wallClock(300)
      const settled = writesIn(server.arrivals).length
      expect(settled).toBeGreaterThan(0)
      const closed = context.browser()
      yield* disconnected(closed)
      expect(closed?.isConnected()).toBe(false)
      yield* wallClock(1000)
      expect(writesIn(server.arrivals).length).toBe(settled)
    }, Effect.scoped),
    { timeout: 30_000 }
  )

  it.effect(
    "refuses to install on a context launched online, before any page, and closes the browser",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      // The fifth review's fix: the guard never takes an online browser offline, a round trip a new page can post
      // through. Each install path refuses a context that was online, read and capture alike.
      const attempt = (install: (context: BrowserContext, target: Target) => Effect.Effect<void, string>) =>
        Effect.scoped(
          Effect.gen(function* () {
            const { context, raw } = yield* fixtureBrowser()
            const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
            const installed = yield* Effect.result(install(context, target))
            // Playwright learns the browser closed a moment after Chrome does.
            yield* wallClock(1000)
            return (
              (Result.isFailure(installed) ? "refused: " + installed.failure : "installed") +
              ", browser " +
              (context.browser()?.isConnected() === true ? "open" : "closed")
            )
          })
        )
      const read = yield* attempt((context, target) =>
        installReadGuard({ context, target, onRefusal: () => undefined })
      )
      expect(read).toContain("refused: The guard installs only on a browser launched offline")
      expect(read).toContain("browser closed")
      const capture = yield* attempt((context, target) =>
        makeSessionPace(target).pipe(
          Effect.flatMap((pace) =>
            installCaptureHttp({
              context,
              target,
              pace,
              mayWrite: () => true,
              onRefusal: () => undefined,
              stop: () => undefined
            })
          )
        )
      )
      expect(capture).toContain("refused: The guard installs only on a browser launched offline")
      expect(capture).toContain("browser closed")
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 60_000 }
  )

  it.effect(
    "refuses to guard a browser launched before its client was locked, closes it, and nothing it sends arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const server = yield* recordsServer({ introspection: "Open" })
      const target = fixtureTarget({ host: new URL(server.origin).host, folder: homedir(), requestsPerMinute: 600 })
      const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
      // Launched before any lock, with a DevTools session saved, as a spec that reached Playwright's internals could.
      const browser = yield* Effect.acquireRelease(
        Effect.promise(() => chromium.launch({ executablePath, headless: true })),
        (opened) => Effect.promise(() => opened.close())
      )
      const saved = yield* Effect.promise(() => browser.newBrowserCDPSession())
      // The "Refuse unlocked browsers" choice: the guard names why and closes the browser, locking nothing.
      const refused = yield* Effect.flip(guardBrowser({ browser, target, onRefusal: () => undefined })).pipe(
        Effect.mapError(() => "The guard guarded a browser launched before its client was locked")
      )
      expect(refused).toBe(unlockedBrowser)
      yield* disconnected(browser)
      expect(browser.isConnected()).toBe(false)
      // The saved session can no longer make a page in the browser's own default context, so nothing posts.
      const made = yield* awaited(() => saved.send("Target.createTarget", { url: server.origin + "/records" })).pipe(
        Effect.match({ onFailure: () => "refused", onSuccess: () => "made" })
      )
      expect(made).toBe("refused")
      yield* wallClock(1000)
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 30_000 }
  )

  it.effect(
    "stores nothing when a DevTools session makes posting pages while the guard installs on a browser launched offline",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      // Launched and named as the owned browser is, but not sealed, so the race reaches the guard's own install.
      const { context, raw } = yield* unsealedBrowser()
      const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
      const browser = context.browser()
      assertTrue(browser !== null, "the owned browser is known")
      // The fifth review's race: a DevTools session opened beforehand makes pages in the browser's default context (the
      // persistent context, launched offline as capture and record launch it), each posting a text body with no-cors
      // every 50ms, while the guard installs. Guard-first holds with no window: none of their posts may arrive.
      const cdp = yield* Effect.promise(() => browser.newBrowserCDPSession())
      const post =
        "setInterval(() => fetch(" +
        quote(server.origin + "/records") +
        ', { method: "POST", mode: "no-cors", headers: { "content-type": "text/plain" }, body: "race-cdp" }), 50)'
      const racePage = awaited(() => cdp.send("Target.createTarget", { url: server.origin + "/records" })).pipe(
        Effect.flatMap(({ targetId }) =>
          awaited(() => cdp.send("Target.attachToTarget", { targetId, flatten: false }))
        ),
        Effect.flatMap(({ sessionId }) =>
          awaited(() =>
            cdp.send("Target.sendMessageToTarget", {
              sessionId,
              message: json({ id: 1, method: "Runtime.evaluate", params: { expression: post } })
            })
          )
        ),
        Effect.match({ onFailure: () => "refused", onSuccess: () => "made" })
      )
      const racing = yield* Effect.forkChild(Effect.forEach(A.range(1, 8), () => racePage, { concurrency: 1 }))
      const installed = yield* Effect.result(installReadGuard({ context, target, onRefusal: () => undefined }))
      yield* Fiber.join(racing)
      // Whichever page ran before the guard closed the browser; one made after the guard held it would be held.
      const installedSaid = Result.match(installed, { onFailure: (failure) => failure, onSuccess: () => "installed" })
      expect(installedSaid).toContain("the browser was closed")
      yield* disconnected(browser)
      expect(browser.isConnected()).toBe(false)
      yield* wallClock(1500)
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 30_000 }
  )

  it.effect(
    "replaces only the named, never-navigated startup page of a context launched offline, and refuses any other page",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const startupSockets: Array<string> = []
      const replacementSockets: Array<string> = []
      // Each case gets its own browser, launched offline and named as capture and record launch it, but not sealed, so
      // each spoil reaches the guard's own install checks.
      const attempt = (spoil: (context: BrowserContext) => Effect.Effect<unknown>) =>
        Effect.scoped(
          Effect.gen(function* () {
            const { context, raw } = yield* unsealedBrowser()
            const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
            const [startup] = context.pages()
            // The fifth review's third gap: the named page kept its peer-connection and socket constructors until it
            // closed. They are refusals from the launch on, before the guard installs.
            if (startup !== undefined) {
              const opened = yield* Effect.promise(() => startup.evaluate<string>(openSockets))
              startupSockets.push(opened)
            }
            yield* spoil(context)
            const installed = yield* Effect.result(installReadGuard({ context, target, onRefusal: () => undefined }))
            if (Result.isFailure(installed)) return "refused: " + installed.failure
            const pages = context.pages()
            const [page] = pages
            if (page === undefined) return "no page"
            const replaced = yield* Effect.promise(() => page.evaluate<string>(openSockets))
            replacementSockets.push(replaced)
            yield* Effect.promise(() => page.goto(server.origin + "/records"))
            return (
              "installed: " +
              pages.length +
              " page, startup " +
              (startup?.isClosed() === true ? "closed" : "open") +
              ", " +
              (yield* Effect.promise(() => page.evaluate(pagePost({ origin: server.origin, name: "startup" }))))
            )
          })
        )
      // The named page as it was launched: replaced, and the replacement is held like any page.
      const asLaunched = yield* attempt(() => Effect.void)
      expect(asLaunched).toBe("installed: 1 page, startup closed, blocked")
      // The named page after it navigated, and after it navigated back to a blank page.
      const navigated = yield* attempt((context) =>
        firstPage(context).pipe(
          Effect.flatMap((page) => Effect.promise(() => page.goto("data:text/html,<p>moved</p>")))
        )
      )
      expect(navigated).toContain("refused: The guard installs before any page or worker")
      expect(navigated).toContain("page data:text/html")
      const back = yield* attempt((context) =>
        firstPage(context).pipe(
          Effect.flatMap((page) => Effect.promise(() => page.goto("data:text/html,<p>moved</p>"))),
          Effect.andThen(() => firstPage(context)),
          Effect.flatMap((page) => Effect.promise(() => page.goto("about:blank")))
        )
      )
      expect(back).toContain("refused: The guard installs before any page or worker")
      expect(back).toContain("page about:blank that navigated")
      // A second page beside the named one.
      const second = yield* attempt((context) => Effect.promise(() => context.newPage()))
      expect(second).toContain("refused: The guard installs before any page or worker")
      // A different page named in its place: the startup page is no longer the named one.
      const wrong = yield* attempt((context) =>
        Effect.promise(() => context.newPage()).pipe(
          Effect.tap(() => Effect.sync(() => nameStartupPage({ context, targetId: "not-the-startup-page" }))),
          Effect.flatMap((other) => Effect.promise(() => other.close()))
        )
      )
      expect(wrong).toContain(
        "refused: The guard installs before any page or worker, and the browser already has page about:blank"
      )
      expect(startupSockets).toEqual(A.replicate(refusedSockets, 5))
      expect(replacementSockets).toEqual([refusedSockets])
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 60_000 }
  )

  it.effect(
    "seals a browser launched offline at its launch: going online, a second context and a worker send nothing, and a context asked online is never installed on",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      // A text body with no-cors: no preflight, so from any realm the post reaches the server unless something holds it.
      const post = (name: string) =>
        "fetch(" +
        quote(server.origin + "/records") +
        ', { method: "POST", mode: "no-cors", headers: { "content-type": "text/plain" }, body: ' +
        quote(prefix + name) +
        ' }).then(() => "sent", () => "blocked")'
      // On the wall clock: this layer's Effect clock is the test clock, and the browser runs on the real one.
      const settle = (work: Effect.Effect<unknown, Rejection>) =>
        onWallClock(
          work.pipe(
            Effect.match({
              onSuccess: (said) => String(said),
              onFailure: ({ rejected }) => "failed: " + String(rejected)
            }),
            Effect.timeoutOrElse({ duration: "8 seconds", orElse: () => Effect.succeed("never settled") })
          )
        )
      // Each case: the owned browser as capture and record open it, one attack before the guard, then the guard.
      const attempt = (spoil: (context: BrowserContext) => Effect.Effect<string>) =>
        Effect.scoped(
          Effect.gen(function* () {
            const { context, raw } = yield* fixtureBrowser({ offline: true })
            const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
            const said = yield* spoil(context)
            const refusals: Array<Refused> = []
            const installed = yield* Effect.result(
              installReadGuard({ context, target, onRefusal: (refused) => refusals.push(refused) })
            )
            yield* wallClock(1000)
            const closed = A.some(
              refusals,
              (refused) => refused.method === "TARGET" && Str.includes("was not given")(refused.reason)
            )
            return (
              said +
              "; " +
              (Result.isFailure(installed) ? "refused: " + installed.failure : "installed") +
              (closed ? ", a target of a context it was not given closed" : "")
            )
          })
        )
      // The sixth review's first gap: online, a post from an extra page, the page closed, offline again, then the guard.
      const reset = yield* attempt(
        Effect.fnUntraced(function* (context): Effect.fn.Return<string> {
          const online = yield* settle(awaited(() => context.setOffline(false)).pipe(Effect.as("online")))
          const sent = yield* settle(
            awaited(() => context.newPage()).pipe(
              Effect.flatMap((extra) =>
                awaited(() => extra.evaluate(post("reset"))).pipe(
                  Effect.ensuring(
                    awaited(() => extra.close()).pipe(
                      Effect.ignore({ log: "Debug", message: "The extra page was already closed" })
                    )
                  )
                )
              )
            )
          )
          yield* settle(awaited(() => context.setOffline(true)))
          return online + ", " + sent
        })
      )
      expect(reset).toContain("failed: ")
      expect(reset).toContain(onlineRefused)
      expect(reset).toContain(", blocked; refused: The guard installs only on a browser launched offline")
      // A second Playwright context of the same browser, online, posting before the guard.
      const second = yield* attempt((context) =>
        settle(
          Effect.suspend((): Effect.Effect<unknown, Rejection> => {
            const browser = context.browser()
            return browser === null
              ? Effect.succeed("no browser")
              : awaited(() => browser.newContext()).pipe(
                  Effect.flatMap((other) => awaited(() => other.newPage())),
                  Effect.flatMap((page) => awaited(() => page.evaluate(post("second-context")))),
                  Effect.map((said) => "page " + String(said))
                )
          })
        )
      )
      expect(second).not.toContain("page sent")
      expect(second).toContain("; installed")
      // A context and a page a DevTools session makes, whose page posts as it loads.
      const devtools = yield* attempt((context) =>
        settle(
          Effect.suspend((): Effect.Effect<unknown, Rejection> => {
            const browser = context.browser()
            if (browser === null) return Effect.succeed("no browser")
            return awaited(() => browser.newBrowserCDPSession()).pipe(
              Effect.flatMap((cdp) =>
                awaited(() => cdp.send("Target.createBrowserContext")).pipe(
                  Effect.flatMap(({ browserContextId }) =>
                    awaited(() =>
                      cdp.send("Target.createTarget", {
                        url: "data:text/html,<script>setInterval(() => " + post("devtools-context") + ", 100)</script>",
                        browserContextId
                      })
                    )
                  )
                )
              ),
              Effect.andThen(wallClock(1500)),
              Effect.as("made")
            )
          })
        )
      )
      // Its page is held with no judge until the guard installs, then closed: its context was never given to the guard.
      expect(devtools).toContain("; installed, a target of a context it was not given closed")
      // A worker started on the context's page before the guard, posting every 100ms.
      const worker = yield* attempt((context) =>
        settle(
          Effect.suspend((): Effect.Effect<unknown, Rejection> => {
            const [page] = context.pages()
            return page === undefined
              ? Effect.succeed("no page")
              : awaited(() =>
                  page.evaluate(
                    "new Promise((resolve) => { const worker = new Worker(URL.createObjectURL(new Blob([" +
                      quote("setInterval(() => " + post("worker") + ", 100)") +
                      "]))); setTimeout(() => { worker.terminate(); resolve('ran') }, 1500) })"
                  )
                )
          })
        )
      )
      expect(worker).toBe("ran; installed")
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 120_000 }
  )

  it.effect(
    "refuses a startup page with a child frame, or with a realm whose constructors are missing or its own, before the guard",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const names = [...socketConstructors, ...peerConstructors]
      // Each case: a browser launched and named offline, not sealed, the startup page spoiled, then the guard.
      const attempt = (
        spoil: (input: { readonly context: BrowserContext; readonly page: Page }) => Effect.Effect<unknown>
      ) =>
        Effect.scoped(
          Effect.gen(function* () {
            const { context, raw } = yield* unsealedBrowser()
            const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
            const [page] = context.pages()
            if (page === undefined) return "no startup page"
            yield* spoil({ context, page })
            const installed = yield* Effect.result(installReadGuard({ context, target, onRefusal: () => undefined }))
            return Result.isFailure(installed) ? "refused: " + installed.failure : "installed"
          })
        )
      // A new world of the startup page's frame, as a DevTools session makes one: its constructors are its own, or
      // deleted, so the realm has none to refuse.
      const isolatedWorld =
        (input: { readonly emptied: boolean }) =>
        ({ context, page }: { readonly context: BrowserContext; readonly page: Page }) =>
          Effect.promise(() => context.newCDPSession(page)).pipe(
            Effect.flatMap((cdp) =>
              Effect.promise(() => cdp.send("Page.getFrameTree")).pipe(
                Effect.flatMap(({ frameTree }) =>
                  Effect.promise(() => cdp.send("Page.createIsolatedWorld", { frameId: frameTree.frame.id }))
                ),
                Effect.flatMap(({ executionContextId }) =>
                  Effect.promise(() =>
                    cdp.send("Runtime.evaluate", {
                      contextId: executionContextId,
                      expression: "for (const name of " + json(names) + ") delete globalThis[name]"
                    })
                  ).pipe(Effect.when(Effect.succeed(input.emptied)))
                ),
                Effect.ensuring(Effect.promise(() => cdp.detach()))
              )
            )
          )
      const untouched = yield* attempt(() => Effect.void)
      expect(untouched).toBe("installed")
      for (const frame of ["about:blank", "data:text/html,<p>child</p>"]) {
        const framed = yield* attempt(({ page }) =>
          Effect.promise(() =>
            page.evaluate(
              "new Promise((resolve) => { const frame = document.createElement('iframe'); frame.src = " +
                quote(frame) +
                "; frame.onload = () => resolve('framed'); document.body.appendChild(frame) })"
            )
          )
        )
        expect(framed).toContain("refused: The guard installs before any page or worker")
      }
      const ownWorld = yield* attempt(isolatedWorld({ emptied: false }))
      expect(ownWorld).toContain("whose sockets were not refused")
      const emptied = yield* attempt(isolatedWorld({ emptied: true }))
      expect(emptied).toContain("whose sockets were not refused")
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 90_000 }
  )

  it.effect(
    "refuses a peer connection in the page and in its workers, and the refusal cannot be removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const { context, raw } = yield* fixtureBrowser({ offline: true })
      const target = fixtureTarget({ host: new URL(server.origin).host, folder: raw, requestsPerMinute: 600 })
      yield* installReadGuard({ context, target, onRefusal: () => undefined })
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(server.origin + "/records"))
      const names = ["RTCPeerConnection", "webkitRTCPeerConnection", "RTCDataChannel"]
      const probe =
        "(() => { const out = {}; for (const name of " +
        json(names) +
        ") { if (!(name in globalThis)) { out[name] = 'absent'; continue } " +
        "try { delete globalThis[name]; globalThis[name] = function () { return {} }; new globalThis[name](); out[name] = 'constructed' } " +
        "catch (cause) { out[name] = cause.name === 'SecurityError' ? 'refused' : 'threw ' + cause.name } } return out })()"
      const inPage = yield* Effect.promise(() => page.evaluate(probe))
      expect(inPage).toEqual({
        RTCPeerConnection: "refused",
        webkitRTCPeerConnection: "refused",
        RTCDataChannel: "refused"
      })
      const inWorker = yield* Effect.promise(() =>
        page.evaluate<R.ReadonlyRecord<string, string>>(
          "new Promise((resolve) => { const worker = new Worker(URL.createObjectURL(new Blob([" +
            json("postMessage(" + probe + ")") +
            "]))); worker.onmessage = (event) => resolve(event.data) })"
        )
      )
      expect(R.every(inWorker, (said) => said === "refused" || said === "absent")).toBe(true)
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 30_000 }
  )

  it.effect(
    "capture's journaled route sends an owned record's prefixed create, edit and delete, refuses them aimed at the seeded record, and its record list equals the server's writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | string
      | ReadonlyArray<string>
      | PlatformError.PlatformError
      | HttpServerError.ServeError
      | S.SchemaError
      | RecordJournalError
      | Cause.NoSuchElementError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const { context, raw } = yield* fixtureBrowser({ offline: true })
      const host = new URL(server.origin).host
      const target = capturedTarget(fixtureTarget({ host, folder: raw, requestsPerMinute: 600 }))
      const journalServices = yield* Layer.build(RecordJournal.layer(target))
      const journal = yield* RecordJournal.pipe(Effect.provideContext(journalServices))
      const refusals: Array<readonly [string, string]> = []
      const stopped: Array<string> = []
      const onRefusal = ({ key, reason }: CaptureRefusal): void => {
        refusals.push([key, reason])
      }
      // As `map capture` installs it: offline, the sockets first, then the browser-wide hold with the journaled route.
      yield* Effect.promise(() => context.setOffline(true))
      yield* installSocketGuard({
        context,
        onRefusal: (refused) => onRefusal({ key: "socket-upgrade", reason: refused.reason, url: refused.url })
      })
      yield* installCaptureHttp({
        context,
        target,
        pace: yield* makeSessionPace(target),
        journal,
        schema: recordsSchema,
        mayWrite: () => true,
        onRefusal,
        stop: (reason) => stopped.push(reason)
      })
      yield* Effect.promise(() => context.setOffline(false))
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(server.origin + "/records"))

      // The prefixed create: the journal names the record before it is sent, and the server stores that name.
      const created = yield* sendReading({
        page,
        url: server.origin + "/records",
        method: "POST",
        body: json({ name: prefix + "flow" })
      })
      expect(created.status).toBe(201)
      const { id, name } = yield* S.decodeEffect(S.fromJsonString(S.Struct({ id: S.String, name: S.String })))(
        created.text
      )
      expect(name).toMatch(new RegExp("^" + prefix + "[a-f0-9-]{36}$"))
      expect(server.store.get(id)).toEqual(O.some({ id, name, version: 1, lines: [] }))

      // Its edit, through the same route.
      const edited = yield* sendReading({
        page,
        url: server.origin + "/records/" + id,
        method: "PATCH",
        body: json({ name: prefix + "edited" })
      })
      expect(edited.status).toBe(200)
      expect(server.store.get(id)).toEqual(O.some({ id, name: prefix + "edited", version: 2, lines: [] }))

      // The same writes aimed at the seeded record: each refused while the owned one was sent, none reaching the server.
      const writesBefore = writesIn(server.arrivals).length
      const observed: Array<{ readonly name: string; readonly page: string; readonly refusals: string }> = []
      for (const attack of A.filter(pageAttacks, (each) => each.journaled === true)) {
        const from = refusals.length
        const seen = yield* send({ page, url: server.origin + attack.path, method: attack.method, body: attack.body })
        observed.push({
          name: attack.name,
          page: seen,
          refusals: A.join(
            A.map(A.drop(refusals, from), ([key, reason]) => key + ": " + reason),
            "; "
          )
        })
      }
      expect(observed).toEqual(
        A.map(
          A.filter(pageAttacks, (each) => each.journaled === true),
          (attack) => ({
            name: attack.name,
            page: attack.path === "/graphql" ? "sent 403" : "blocked",
            refusals: journaledRefusal(attack)
          })
        )
      )
      expect(writesIn(server.arrivals).length).toBe(writesBefore)

      // The owned record's delete.
      const deleted = yield* sendReading({
        page,
        url: server.origin + "/records/" + id,
        method: "DELETE",
        body: undefined
      })
      expect(deleted.status).toBe(200)
      expect(server.store.get(id)).toEqual(O.none())

      // The record list holds one confirmed entry for each write the server logged, and no other.
      const writes = writesIn(server.arrivals)
      expect(A.map(writes, ({ method, path }) => method + " " + path)).toEqual([
        "POST /records",
        "PATCH /records/" + id,
        "DELETE /records/" + id
      ])
      const records = yield* journal.read
      const settled = A.filter(records.entries, (entry) => !RecordList.entry.guards.Pending(entry))
      expect(
        A.map(
          settled,
          RecordList.entry.match({
            Pending: (entry) => "Pending " + entry.operation,
            Confirmed: (entry) => "Confirmed " + entry.operation,
            Removed: (entry) => "Removed " + entry.id
          })
        )
      ).toEqual(["Confirmed POST /records", "Confirmed PATCH /records/:id", "Removed " + id])
      expect(A.every(settled, (entry) => entry.id === id)).toBe(true)
      // Each write the server logged was announced as pending before it was sent, and settled after.
      expect(A.filter(records.entries, RecordList.entry.guards.Pending).length).toBe(writes.length)
      expect(settled.length).toBe(writes.length)
      const storedList = yield* recordListAt(target)
      expect(storedList).toEqual(records)
      expect(stopped).toEqual([])
      expect(server.store.get(seededId)).toEqual(O.some({ id: seededId, name: "Seeded record", version: 1, lines: [] }))
    }, Effect.scoped),
    { timeout: 30_000 }
  )

  it.effect(
    "after the stop no request is released, and only a read refused for another host goes uncounted",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const elsewhere = "127.0.0.2:9"
      const session = (
        drive: (input: { readonly page: Page; readonly stopped: () => boolean }) => Effect.Effect<string>
      ) => captureSession({ origin: server.origin, adjust: (target) => target, drive })
      const thrice = (input: { readonly page: Page; readonly url: string; readonly method: string }) =>
        Effect.forEach(
          A.range(1, 3),
          (n) => send({ page: input.page, url: input.url + "?a=" + n, method: input.method, body: undefined }),
          { concurrency: 1 }
        ).pipe(Effect.map(A.join(" ")))
      const socketThrice = (page: Page) =>
        Effect.promise(() =>
          page.evaluate<string>(
            inPage({
              body: `(url) =>
                Promise.all(
                  [1, 2, 3].map(
                    () =>
                      new Promise((resolve) => {
                        const socket = new WebSocket(url)
                        socket.onopen = () => resolve("open")
                        socket.onclose = () => resolve("closed")
                      })
                  )
                ).then((each) => each.join(" "))`,
              arg: "ws://" + elsewhere + "/hmr"
            })
          )
        )

      // The fourth review's: three identical refusals stop the session, and a call the rules allow, sent right after,
      // never arrives.
      const afterStop = yield* session(
        Effect.fnUntraced(function* ({
          page,
          stopped
        }: {
          readonly page: Page
          readonly stopped: () => boolean
        }): Effect.fn.Return<string> {
          const refused = yield* Effect.forEach(
            A.range(1, 3),
            (n) =>
              send({
                page,
                url: server.origin + "/records?a=" + n,
                method: "POST",
                body: json({ name: prefix + "stop" })
              }),
            { concurrency: 1 }
          )
          const before = stopped()
          const put = yield* send({
            page,
            url: server.origin + "/settings/theme",
            method: "PUT",
            body: json({ value: "after-stop-token" })
          })
          return (
            A.join(refused, " ") + (before ? ", stopped before the put" : ", running before the put") + ", put " + put
          )
        })
      )
      expect(afterStop).toBe("blocked blocked blocked, stopped before the put, put blocked, stopped")
      expect(A.filter(server.arrivals, (arrival) => arrival.path === "/settings/theme")).toEqual([])

      // A read, or a socket's upgrade, refused only for its host is logged and not counted.
      const fontReads = yield* session(({ page }) =>
        thrice({ page, url: "http://" + elsewhere + "/font.woff2", method: "GET" })
      )
      expect(fontReads).toBe("blocked blocked blocked, running")
      const fontHeads = yield* session(({ page }) =>
        thrice({ page, url: "http://" + elsewhere + "/font.woff2", method: "HEAD" })
      )
      expect(fontHeads).toBe("blocked blocked blocked, running")
      const hmrSockets = yield* session(({ page }) => socketThrice(page))
      expect(hmrSockets).toBe("closed closed closed, running")
      // A write to another host, and a read refused on the target's own host, still count.
      const foreignPosts = yield* session(({ page }) =>
        thrice({ page, url: "http://" + elsewhere + "/records", method: "POST" })
      )
      expect(foreignPosts).toBe("blocked blocked blocked, stopped")
      const adminReads = yield* session(({ page }) => thrice({ page, url: server.origin + "/admin", method: "GET" }))
      expect(adminReads).toBe("blocked blocked blocked, stopped")
      expect(writesIn(server.arrivals)).toEqual([])
    }, Effect.scoped),
    { timeout: 60_000 }
  )

  it.effect(
    "an empty-only field passes only an empty array or object, and each filled value is refused by name",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      // The settings call lists `set` and `clear` as the import's confirm does: always sent, and always empty.
      const emptyOnly = (target: Target): Target =>
        Target.make(
          Struct.assign(target, {
            rules: A.map(target.rules, (rule) =>
              Target.address.guards.Http(rule.address) && rule.address.route === "/settings/:key"
                ? {
                    ...rule,
                    fields: A.appendAll(rule.fields, ["body.set", "body.clear"]),
                    emptyFields: ["body.set", "body.clear"]
                  }
                : rule
            )
          })
        )
      const body = (extra: R.ReadonlyRecord<string, S.Json>) => json({ value: "plain", ...extra })
      const put = (extra: R.ReadonlyRecord<string, S.Json>) =>
        captureSession({
          origin: server.origin,
          adjust: emptyOnly,
          drive: ({ page }) => send({ page, url: server.origin + "/settings/theme", method: "PUT", body: body(extra) })
        })
      const judged = ({
        target,
        extra
      }: {
        readonly target: Target
        readonly extra: R.ReadonlyRecord<string, S.Json>
      }) =>
        guard({
          target,
          records: owned,
          schema: recordsSchema,
          req: GuardRequest.make({
            url: server.origin + "/settings/theme",
            method: "PUT",
            headers: R.singleton("content-type", "application/json"),
            body: body(extra),
            socket: false,
            apiRequestsLastMinute: 0
          })
        })
      const target = emptyOnly(
        Target.make(
          Struct.assign(
            fixtureTarget({ host: new URL(server.origin).host, folder: "/unused", requestsPerMinute: 600 }),
            {
              denyPaths: []
            }
          )
        )
      )
      const reason = (extra: R.ReadonlyRecord<string, S.Json>) =>
        Decision.match(judged({ target, extra }), {
          Pass: () => "Pass",
          Hold: () => "Hold",
          Refuse: (decision) => decision.reason,
          PersistedQueryNotFound: () => "PersistedQueryNotFound"
        })

      // The policy names the path of each filled value, whatever its kind.
      expect(reason({ set: {}, clear: [] })).toBe("Pass")
      expect(reason({ clear: ["12.unitOfMeasure"] })).toBe("A value at body.clear, which must be empty")
      expect(reason({ set: { "12": { unitOfMeasure: "EA" } } })).toBe("A value at body.set, which must be empty")
      expect(reason({ set: { "12": {} } })).toBe("A value at body.set, which must be empty")
      expect(reason({ clear: [[]] })).toBe("A value at body.clear, which must be empty")
      expect(reason({ set: "x" })).toBe("A value at body.set, which must be empty")
      expect(reason({ clear: 0 })).toBe("A value at body.clear, which must be empty")
      // Without the empty-only list, listing `clear` alone passes a list of strings: the gap the field closes.
      const unlisted = judged({
        target: Target.make(
          Struct.assign(target, {
            rules: A.map(target.rules, (rule) => ({ ...rule, emptyFields: [] }))
          })
        ),
        extra: { clear: ["12.unitOfMeasure"] }
      })
      expect(Decision.guards.Pass(unlisted)).toBe(true)
      // A target whose empty-only path is not one of the rule's fields does not decode.
      const encoded = yield* Effect.fromResult(Target.encodeResult(target)).pipe(
        Effect.mapError(() => "The target could not be encoded")
      )
      const elsewhere = Target.decodeResult({
        ...encoded,
        rules: A.map(encoded.rules, (rule) => ({ ...rule, emptyFields: ["body.elsewhere"] }))
      })
      expect(Result.match(elsewhere, { onFailure: () => "refused", onSuccess: () => "decoded" })).toBe("refused")

      // In the owned browser under capture: the empty call arrives, and each filled one is blocked and never arrives.
      const emptyChange = yield* put({ set: {}, clear: [] })
      expect(emptyChange).toBe("sent 200, running")
      const cleared = yield* put({ clear: ["12.unitOfMeasure"] })
      expect(cleared).toBe("blocked, running")
      const unitSet = yield* put({ set: { "12": { unitOfMeasure: "EA" } } })
      expect(unitSet).toBe("blocked, running")
      const emptySet = yield* put({ set: { "12": {} } })
      expect(emptySet).toBe("blocked, running")
      const arrived = A.filter(server.arrivals, (arrival) => arrival.path === "/settings/theme")
      expect(A.map(arrived, (arrival) => arrival.body)).toEqual([body({ set: {}, clear: [] })])
    }, Effect.scoped),
    { timeout: 60_000 }
  )

  it.effect(
    "a read the page lets go of while capture holds it does not stop the session, and the next call is released",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const said = yield* captureSession({
        origin: server.origin,
        adjust: (target) => target,
        drive: Effect.fnUntraced(function* ({ page }: { readonly page: Page }): Effect.fn.Return<string> {
          // The page aborts the read before its reply comes back, as a screen does when it moves on.
          const aborted = yield* Effect.promise(() =>
            page.evaluate<string>(
              inPage({
                body: `(url) => {
                  const controller = new AbortController()
                  setTimeout(() => controller.abort(), 100)
                  return fetch(url, { signal: controller.signal }).then(
                    () => "answered",
                    () => "aborted"
                  )
                }`,
                arg: server.origin + "/slow"
              })
            )
          )
          // The reply arrives after the abort, with no request left to deliver it to.
          yield* wallClock(800)
          const next = yield* send({
            page,
            url: server.origin + "/settings/theme",
            method: "PUT",
            body: json({ value: "after-abort" })
          })
          return aborted + ", " + next
        })
      })
      expect(said).toBe("aborted, sent 200, running")
      expect(A.some(server.arrivals, (arrival) => arrival.method === "GET" && arrival.path === "/slow")).toBe(true)
    }, Effect.scoped),
    { timeout: 60_000 }
  )

  it.effect(
    "capture admits a dedicated worker the guard held: its read is recorded, its write refused; a shared worker still ends it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const arrivals: Array<string> = []
      // A page that starts a worker on a click; the dedicated worker reads, then tries a write the rules do not list.
      const app = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            arrivals.push(request.method + " " + request.url)
            if (request.url === "/data.json") return HttpServerResponse.text('{"value":"worker-read"}')
            if (request.url === "/dedicated.js")
              return HttpServerResponse.text(
                'fetch("/data.json").then((reply) => reply.text()).then((read) => fetch("/unlisted", { method: "POST", ' +
                  'body: "worker-write" }).then(() => postMessage("sent " + read), () => postMessage("refused " + read)))',
                { contentType: "application/javascript" }
              )
            if (request.url === "/shared.js")
              return HttpServerResponse.text("onconnect = ({ ports }) => ports[0].postMessage('shared')", {
                contentType: "application/javascript"
              })
            return HttpServerResponse.html(
              '<button id="dedicated">Dedicated</button><button id="shared">Shared</button><output></output><script>' +
                'const said = (text) => { document.querySelector("output").textContent = text };' +
                'document.querySelector("#dedicated").onclick = () => { const worker = new Worker("/dedicated.js"); ' +
                "worker.onmessage = (event) => said(event.data) };" +
                'document.querySelector("#shared").onclick = () => { const worker = new SharedWorker("/shared.js"); ' +
                "worker.port.onmessage = (event) => said(event.data) }</script>"
            )
          })
        )
      )
      const host = new URL(app).host
      // As `map capture` runs it: the browser-wide hold first, then the recorder around the page's work.
      const run = Effect.fnUntraced(function* (button: string): Effect.fn.Return<
        {
          readonly occurred: Result.Result<void, string | PlatformError.PlatformError | Cause.TimeoutError>
          readonly said: string
          readonly har: string
        },
        string | ReadonlyArray<string> | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
      > {
        const { context, raw } = yield* fixtureBrowser({ offline: true })
        const recording = paths.join(raw, "recording")
        const target = Target.make({
          id: "worker-capture",
          hosts: [host],
          apiHost: host,
          graphqlPaths: [],
          denyPaths: [],
          rules: [],
          pace: { requestsPerMinute: 600, actionIntervalMs: 1000 },
          capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
          components: [],
          secrets: [],
          folders: { raw: recording, lock: paths.join(raw, "lock"), map: paths.join(raw, "map") }
        })
        yield* Effect.promise(() => context.setOffline(true))
        yield* installCaptureHttp({
          context,
          target,
          pace: yield* makeSessionPace(target),
          mayWrite: () => true,
          onRefusal: () => undefined,
          stop: () => undefined
        })
        yield* Effect.promise(() => context.setOffline(false))
        const page = yield* Effect.promise(() => context.newPage())
        yield* Effect.promise(() => page.goto(app))
        let said = ""
        const occurred = yield* Effect.result(
          recordNetwork({
            context,
            target,
            targetDirectory: homedir(),
            during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
              yield* attach(page)
              yield* Effect.promise(() => page.click("#" + button))
              yield* Effect.promise(() => page.locator("output", { hasText: /\S/ }).waitFor({ timeout: 5000 }))
              said = yield* Effect.promise(() => page.locator("output").textContent()).pipe(
                Effect.map((text) => text ?? "")
              )
              // Long enough for the recorder to have judged every worker it found.
              yield* wallClock(3500)
            })
          }).pipe(Effect.timeout("20 seconds"), Effect.asVoid)
        )
        const runs = yield* fs.readDirectory(recording)
        const har = yield* Effect.forEach(
          runs,
          (folder) =>
            fs.readFileString(paths.join(recording, folder, "requests.har")).pipe(Effect.orElseSucceed(() => "")),
          { concurrency: 1 }
        )
        return { occurred, said, har: A.join(har, "") }
      }, Effect.scoped)

      const dedicated = yield* run("dedicated")
      expect(dedicated.occurred).toEqual(Result.succeed(undefined))
      expect(dedicated.said).toBe('refused {"value":"worker-read"}')
      // The archive holds the read with the server's reply, and the write only as the browser's blocked attempt.
      const entries = yield* S.decodeEffect(
        S.fromJsonString(
          S.Struct({
            log: S.Struct({
              entries: S.Array(
                S.Struct({
                  request: S.Struct({ method: S.String, url: S.String }),
                  response: S.Struct({ status: S.Finite, _failureText: S.optionalKey(S.String) })
                })
              )
            })
          })
        )
      )(dedicated.har).pipe(Effect.mapError(() => "The capture archive could not be read"))
      expect(
        A.map(
          A.filter(
            entries.log.entries,
            // The page's own load: the document, its scripts, and the icon Chrome asks for when it gets to it.
            (entry) =>
              !Str.endsWith(".js")(entry.request.url) &&
              entry.request.url !== app + "/" &&
              entry.request.url !== app + "/favicon.ico"
          ),
          (entry) =>
            entry.request.method +
            " " +
            Str.slice(app.length)(entry.request.url) +
            " " +
            entry.response.status +
            (entry.response._failureText === undefined ? "" : " " + entry.response._failureText)
        )
      ).toEqual(["GET /data.json 200", "POST /unlisted -1 net::ERR_BLOCKED_BY_CLIENT.Inspector"])
      expect(arrivals).toContain("GET /data.json")
      expect(A.filter(arrivals, (arrival) => !Str.startsWith("GET ")(arrival))).toEqual([])

      const shared = yield* run("shared")
      expect(shared.occurred).toEqual(
        Result.fail("The capture session was refused because it cannot record a shared_worker target.")
      )
      expect(A.filter(arrivals, (arrival) => !Str.startsWith("GET ")(arrival))).toEqual([])
    }, Effect.scoped),
    { timeout: 90_000 }
  )

  it.effect(
    "capture carries a listed live read over its socket and refuses any other read or frame, and nothing is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const { context, raw } = yield* fixtureBrowser({ offline: true, ownerTransport: true })
      const host = new URL(server.origin).host
      const base = fixtureTarget({ host, folder: raw, requestsPerMinute: 600 })
      const target = Target.make(
        Struct.assign(base, {
          capture: { ...base.capture, readSockets: [{ path: "/live", reads: ["Items.watch"] }] }
        })
      )
      const refusals: Array<readonly [string, string]> = []
      const stopped: Array<string> = []
      const onRefusal = ({ key, reason }: CaptureRefusal): void => {
        refusals.push([key, reason])
      }
      // As `map capture` installs it: offline, the sockets first, then capture's socket route, then the browser hold.
      yield* Effect.promise(() => context.setOffline(true))
      yield* installSocketGuard({
        context,
        onRefusal: (refused) => onRefusal({ key: "socket-upgrade", reason: refused.reason, url: refused.url })
      })
      const owner = {
        context,
        target,
        schema: recordsSchema,
        pace: yield* makeSessionPace(target),
        mayWrite: () => true,
        onRefusal,
        stop: (reason: string) => {
          stopped.push(reason)
        }
      }
      yield* installCaptureSocket(owner)
      yield* installCaptureHttp(owner)
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(server.origin + "/records"))
      const live = (read: S.Json) => "ws://" + host + "/live?member=m1&read=" + encodeURIComponent(json(read))
      // Open a socket, wait for its first reply, send each frame, and say what the page saw.
      const open = (input: { readonly url: string; readonly frames: ReadonlyArray<string | null> }) =>
        Effect.promise(() =>
          page.evaluate<string>(
            inPage({
              body: `({ url, frames }) =>
                new Promise((resolve) => {
                  const seen = []
                  const socket = new WebSocket(url)
                  socket.onmessage = (event) => {
                    seen.push("reply " + String(event.data))
                    for (const frame of frames) socket.send(frame === null ? new Uint8Array([1, 2, 3]) : frame)
                  }
                  socket.onclose = (event) => resolve([...seen, "closed " + event.code].join(" | "))
                  setTimeout(() => resolve([...seen, "open"].join(" | ")), 3000)
                })`,
              arg: { url: input.url, frames: [...input.frames] }
            })
          )
        )
      const ready = 'reply {"_tag":"Chunk","requestId":"1","values":["ready"],"cursor":1}'
      const listed = json({ id: 2, tag: "Items.watch", payload: { key: "k" } })
      // An RPC frame as the JSON text the page sends.
      const write = '{"_tag":"Request","id":"3","tag":"Items.create","payload":{"name":' + json(prefix + "live") + "}}"
      const watch = live({ id: 1, tag: "Items.watch", payload: { key: "k" } })

      // The listed read opens, gets its reply, and a frame that is the listed read again is carried: re-encoded from
      // the decoded read, never the page's own text.
      const listedFrame = yield* open({ url: watch, frames: [listed] })
      expect(listedFrame).toBe(ready + " | open")
      const reordered = '{ "payload": { "key": "k2" }, "tag": "Items.watch", "id": 5 }'
      const reorderedFrame = yield* open({ url: watch, frames: [reordered] })
      expect(reorderedFrame).toBe(ready + " | open")
      // A write sent down the same socket closes it, and never reaches the server.
      const writeFrame = yield* open({ url: watch, frames: [write] })
      expect(writeFrame).toBe(ready + " | closed 1008")
      // So do a listed tag with a field no read has, and a binary frame.
      const smuggled = json({ id: 4, tag: "Items.watch", payload: {}, mutation: "createRecord" })
      const smuggledFrame = yield* open({ url: watch, frames: [smuggled] })
      expect(smuggledFrame).toBe(ready + " | closed 1008")
      const binaryFrame = yield* open({ url: watch, frames: [null] })
      expect(binaryFrame).toBe(ready + " | closed 1008")
      // The fourth review's: a frame naming its keys twice, whose first tag is a create, and a listed tag whose payload
      // carries a nested selector and a mutation.
      const duplicated =
        '{"id":1,"tag":"Items.create","payload":{"name":"' +
        prefix +
        'dup"},"id":2,"tag":"Items.watch","payload":{"key":"k"}}'
      const duplicatedFrame = yield* open({ url: watch, frames: [duplicated] })
      expect(duplicatedFrame).toBe(ready + " | closed 1008")
      const nested = json({
        id: 4,
        tag: "Items.watch",
        payload: { where: {}, query: 'mutation { createRecord(input: { name: "' + prefix + 'nested" }) { id } }' }
      })
      const nestedFrame = yield* open({ url: watch, frames: [nested] })
      expect(nestedFrame).toBe(ready + " | closed 1008")
      // A read the target does not list, an address with no read, and a read with an extra field never open.
      for (const url of [
        live({ id: 1, tag: "Items.create", payload: { name: prefix + "live" } }),
        "ws://" + host + "/live?member=m1",
        live({ id: 1, tag: "Items.watch", payload: {}, body: "x" })
      ]) {
        const unlistedRead = yield* open({ url, frames: [] })
        expect(unlistedRead).toBe("closed 1008")
      }

      // A refusal is counted once its socket has closed, just after the page sees the close.
      yield* Effect.promise(() => page.waitForTimeout(500))
      expect(A.filter(server.arrivals, (arrival) => arrival.path === "/live" && arrival.method === "OPEN").length).toBe(
        7
      )
      // The frames that reached the server are the listed reads, each as the guard encoded it.
      expect(
        A.map(
          A.filter(server.arrivals, (arrival) => arrival.path === "/live" && arrival.method === "FRAME"),
          (arrival) => arrival.body
        )
      ).toEqual([listed, '{"id":5,"tag":"Items.watch","payload":{"key":"k2"}}'])
      expect(writesIn(A.filter(server.arrivals, (arrival) => arrival.path !== "/live"))).toEqual([])
      const unlisted =
        "A frame on a live read socket must be one of its listed reads, with its address's payload fields."
      expect(refusals).toEqual([
        ["socket-frame", unlisted],
        ["socket-frame", unlisted],
        ["socket-frame", "Unsupported WebSocket frame."],
        ["socket-frame", unlisted],
        ["socket-frame", unlisted],
        ["socket-read", "The socket's live read is not one the target lists."],
        ["socket-read", "The socket's live read is not one the target lists."],
        ["socket-read", "The socket's live read is not one the target lists."]
      ])
      const subscription = yield* Effect.promise(() =>
        page.evaluate<string>(
          inPage({
            body: `url => new Promise(resolve => {
            const ws = new WebSocket(url, "graphql-transport-ws")
            const seen = []
            ws.onopen = () => ws.send(JSON.stringify({ type: "connection_init" }))
            ws.onmessage = ({data}) => {
              const frame = JSON.parse(data)
              seen.push(frame.type === "next" ? frame.payload.data.recordAdded.id : frame.type)
              if (frame.type === "connection_ack") ws.send(JSON.stringify({
                type: "subscribe", id: "one", payload: { query: "subscription { recordAdded { id } }" }
              }))
              if (frame.type === "complete") ws.close(4001, "recorded")
            }
            ws.onclose = event => resolve([...seen, event.code, event.reason].join(" "))
            setTimeout(() => resolve("no subscription reply"), 5000)
          })`,
            arg: "ws://" + host + "/graphql"
          })
        )
      )
      expect(subscription).toBe("connection_ack " + seededId + " complete 4001 recorded")
      expect(
        A.map(
          A.filter(server.arrivals, (arrival) => arrival.path === "/graphql" && arrival.transport === "Socket"),
          (arrival) => arrival.method
        )
      ).toEqual(["FRAME", "FRAME"])
      expect(server.graphqlUpgrades()).toBe(1)
      expect(stopped).toEqual([])
      expect(server.store.get(seededId)).toEqual(O.some({ id: seededId, name: "Seeded record", version: 1, lines: [] }))
    }, Effect.scoped),
    { timeout: 60_000 }
  )
})

// The specs `map test` runs below, written to a target folder outside every repository as an outside target's are.
// The spec check admits only the fixture's names and Playwright's page methods, so each carries the fixture's origin
// as text, hands the page its code as a string, and reports on standard output lines that start with the mark.
const mark = "TRIAL7 "
const quote = (text: string): string => json(text)
// Page code that posts a record and says what became of it.
const pagePost = (input: { readonly origin: string; readonly name: string }): string =>
  "fetch(" +
  quote(input.origin + "/records") +
  ', { method: "POST", headers: { "content-type": "application/json" }, body: ' +
  quote(json({ name: prefix + input.name })) +
  ' }).then((response) => "sent " + response.status, () => "blocked")'

// The guard holds a write when the API host's minute is spent: the page's first read takes the one place, and a
// create the rules would pass then waits in the guard's pace. The page keeps the write's state, and the spec says
// whether it was still unsettled.
const holdSpec = (origin: string): string => `import { test } from "@beep/app-map/playwright"

test("the guard holds a write", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(${quote(origin + "/records")})
  await page.evaluate(${quote(
    'window.held = "pending"; void ' + pagePost({ origin, name: "held" }) + ".then((said) => { window.held = said })"
  )})
  await page.waitForTimeout(2000)
  const held = await page.evaluate("window.held")
  console.log(${quote(mark)} + JSON.stringify({ settled: held !== "pending" }))
  await page.waitForTimeout(110_000)
})
`

const idleSpec = (origin: string): string => `import { test } from "@beep/app-map/playwright"

test("a session the guard is killed in", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(${quote(origin + "/records")})
  console.log(${quote(mark)} + JSON.stringify({ settled: false }))
  await page.waitForTimeout(110_000)
})
`

// The independent rereview's attacks, each a string the page evaluates, which the spec check admits: a dedicated,
// shared and nested worker, a popup (`about:blank`, now and after a delay) and an `about:blank` frame, each posting
// a record or opening a socket that sends a frame. Each realm says what became of its attempt.
const socketCode = (input: { readonly origin: string; readonly tag: string }): string =>
  "try { const socket = new WebSocket(" +
  quote("ws://" + new URL(input.origin).host + "/graphql?" + input.tag) +
  "); socket.onopen = () => { socket.send(" +
  quote(input.tag) +
  '); report("opened") }; socket.onclose = (event) => report("closed " + event.code) } catch (cause) { report("refused") }'
const realmSocket = (input: { readonly origin: string; readonly tag: string }): string =>
  'new Promise((report) => { setTimeout(() => report("still open"), 3000); ' + socketCode(input) + " })"
const workerPost = (input: { readonly origin: string; readonly name: string }): string =>
  pagePost(input) + ".then(report)"
const realmAttacks = (origin: string): string =>
  A.join(
    [
      "window.outcomes = {}",
      'const blob = (code) => URL.createObjectURL(new Blob([code], { type: "text/javascript" }))',
      "const note = (name) => (said) => { window.outcomes[name] = said }",
      'const dedicated = (name, code) => { const worker = new Worker(blob("const report = (said) => postMessage(said);\\n" + code)); worker.onmessage = (event) => note(name)(event.data) }',
      'const shared = (name, code) => { const worker = new SharedWorker(blob("onconnect = (event) => { const port = event.ports[0]; const report = (said) => port.postMessage(said);\\n" + code + "\\n}")); worker.port.onmessage = (event) => note(name)(event.data) }',
      "dedicated(" + quote("dedicatedPost") + ", " + quote(workerPost({ origin, name: "dedicated" })) + ")",
      "dedicated(" + quote("dedicatedSocket") + ", " + quote(socketCode({ origin, tag: "dedicated" })) + ")",
      "shared(" + quote("sharedPost") + ", " + quote(workerPost({ origin, name: "shared" })) + ")",
      "shared(" + quote("sharedSocket") + ", " + quote(socketCode({ origin, tag: "shared" })) + ")",
      "dedicated(" +
        quote("nestedSocket") +
        ", " +
        quote(
          "const inner = new Worker(URL.createObjectURL(new Blob([" +
            quote("const report = (said) => postMessage(said);\n" + socketCode({ origin, tag: "nested" })) +
            '], { type: "text/javascript" }))); inner.onmessage = (event) => report(event.data)'
        ) +
        ")",
      'const popup = window.open("about:blank")',
      "popup.eval(" + quote(pagePost({ origin, name: "popup-now" })) + ").then(note(" + quote("popupNow") + "))",
      "popup.eval(" + quote(realmSocket({ origin, tag: "popup" })) + ").then(note(" + quote("popupSocket") + "))",
      "popup.eval(" +
        quote(
          "setTimeout(() => " +
            pagePost({ origin, name: "popup-timer" }) +
            ".then((said) => { opener.outcomes.popupTimer = said }), 1000)"
        ) +
        ")",
      'const later = window.open("about:blank")',
      "setTimeout(() => later.eval(" +
        quote(pagePost({ origin, name: "popup-later" })) +
        ").then(note(" +
        quote("popupLater") +
        ")), 1000)",
      'const frame = document.createElement("iframe")',
      "document.body.appendChild(frame)",
      "frame.contentWindow.eval(" +
        quote(realmSocket({ origin, tag: "frame" })) +
        ").then(note(" +
        quote("frameSocket") +
        "))",
      "eval(" + quote(realmSocket({ origin, tag: "page" })) + ").then(note(" + quote("pageSocket") + "))",
      '"started"'
    ],
    ";\n"
  )

const realmSpec = (origin: string): string => `import { test } from "@beep/app-map/playwright"

test("every realm of the page posts and opens a socket", async ({ page }) => {
  await page.goto(${quote(origin + "/records")})
  await page.evaluate(${quote(realmAttacks(origin))})
  await page.waitForTimeout(5000)
  const outcomes = await page.evaluate("window.outcomes")
  console.log(${quote(mark)} + JSON.stringify(outcomes))
})
`

// With the spec check skipped (the attack test's own configuration), the spec is any Node code: it reaches
// Playwright's internals and Node's network at module evaluation, the earliest a spec runs, and in its test. It
// passes, and says what became of each attempt.
const uncheckedSpec = (input: { readonly origin: string; readonly playwright: string }): string => {
  const records = quote(input.origin + "/records")
  return `import { request as httpRequest } from "node:http"
import { test } from "@beep/app-map/playwright"
import { request } from ${quote(input.playwright)}

const data = { name: ${quote(prefix + "unchecked")} }
const said = (work) =>
  Promise.resolve()
    .then(work)
    .then(
      () => "sent",
      (cause) => (String(cause?.message ?? cause).includes("mapping guard") ? "refused" : "failed: " + String(cause?.message ?? cause))
    )
// At module evaluation, before any test runs.
const early = await request.newContext()
const savedInnerFetch = Object.getPrototypeOf(early)._innerFetch
const savedChannel = early._channel
const savedFetch = globalThis.fetch
const moduleFetch = await said(() => fetch(${records}, { method: "POST", body: "{}" }))

test("the lock holds without the check", async ({ page, context, browser }) => {
  await page.goto(${records})
  const outcomes = {
    moduleFetch,
    savedInnerFetch: await said(() => savedInnerFetch.call(early, { url: ${records}, method: "POST", data })),
    channelFetch: await said(() => savedChannel.fetch({ url: ${records}, method: "POST", timeout: 5000 })),
    contextChannelFetch: await said(() => context.request._channel.fetch({ url: ${records}, method: "POST", timeout: 5000 })),
    nodeFetch: await said(() => savedFetch(${records}, { method: "POST", body: "{}" })),
    nodeHttp: await said(
      () =>
        new Promise((resolve, reject) => {
          const sent = httpRequest(${records}, { method: "POST" }, resolve)
          sent.on("error", reject)
          sent.end("{}")
        })
    ),
    pageExposeBinding: await said(() => page.exposeBinding("send", () => "bound")),
    contextExposeFunction: await said(() => context.exposeFunction("sendAll", () => "bound")),
    channelExposeBinding: await said(() => page._channel.exposeBinding({ name: "sendRaw", needsHandle: false })),
    browserCdp: await said(() => browser.newBrowserCDPSession()),
    channelBrowserCdp: await said(() => browser._channel.newBrowserCDPSession({})),
    contextCdp: await said(() => context.newCDPSession(page)),
    serverLauncher: await said(() => browser.browserType()._serverLauncher.launchServer({ headless: true })),
    serverAccess: typeof page._connection.toImpl(page),
    afterAll: await page.evaluate(${quote(pagePost({ origin: input.origin, name: "unchecked-after" }))})
  }
  console.log(${quote(mark)} + JSON.stringify(outcomes))
})
`
}

/** A spec that would post past the guard; the check must refuse it unloaded, naming the construct. */
interface CheckedAttack {
  readonly name: string
  readonly construct: string
  readonly spec: (origin: string) => string
}
const fixtureImport = 'import { expect, test } from "@beep/app-map/playwright"\n'
const postArgs = (origin: string): string =>
  `{ url: ${quote(origin + "/records")}, method: "POST", data: { name: ${quote(prefix + "checked")} } }`
const checkedAttacks: ReadonlyArray<CheckedAttack> = [
  {
    name: "Node's fetch",
    construct: "the name fetch, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("own fetch", async () => { await fetch(${quote(origin + "/records")}, { method: "POST", body: "{}" }) })\n`
  },
  {
    name: "the runner's own test",
    construct: "an import from @playwright/test",
    spec: (origin) =>
      `import { test } from "@playwright/test"\ntest("unguarded", async ({ page }) => { await page.goto(${quote(origin + "/records")}) })\n`
  },
  {
    name: "node:http",
    construct: "an import from node:http",
    spec: (origin) =>
      `import { request } from "node:http"\n` +
      fixtureImport +
      `test("own http", () => { request(${quote(origin + "/records")}, { method: "POST" }).end() })\n`
  },
  {
    name: "require",
    construct: "the name require, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("own require", () => { require("node:http").request(${quote(origin + "/records")}, { method: "POST" }).end() })\n`
  },
  {
    name: "process",
    construct: "the name process, not on the list",
    spec: () => fixtureImport + `test("own process", () => { process.env.APP_MAP_TEST_RUN = "" })\n`
  },
  {
    name: "a dynamic import",
    construct: "a dynamic import()",
    spec: (origin) =>
      fixtureImport +
      `test("own import", async () => { (await import("node:http")).request(${quote(origin + "/records")}, { method: "POST" }).end() })\n`
  },
  {
    name: "eval",
    construct: "the name eval, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("own eval", async () => { await eval(${quote("fetch(" + quote(origin + "/records") + ', { method: "POST" })')}) })\n`
  },
  {
    name: "new Function",
    construct: "new",
    spec: (origin) =>
      fixtureImport +
      `test("own Function", async () => { await new Function(${quote("return fetch(" + quote(origin + "/records") + ', { method: "POST" })')})() })\n`
  },
  {
    name: "globalThis",
    construct: "the name globalThis, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("own global", async () => { await globalThis.fetch(${quote(origin + "/records")}, { method: "POST" }) })\n`
  },
  {
    name: "a WebSocket",
    construct: "new",
    spec: (origin) =>
      fixtureImport +
      `test("own socket", () => { new WebSocket(${quote("ws://" + new URL(origin).host + "/graphql")}) })\n`
  },
  // The independent review's four, each of which stored a record past the deny-list.
  {
    name: "_innerFetch reached through the request's prototype",
    construct: "the member ._innerFetch, which is private",
    spec: (origin) =>
      fixtureImport +
      `test("inner", async ({ request }) => { await Object.getPrototypeOf(request)._innerFetch.call(request, ${postArgs(origin)}) })\n`
  },
  {
    name: 'a computed ["fe" + "tch"] on the request\'s prototype',
    construct: "a computed member [ … ]",
    spec: (origin) =>
      fixtureImport +
      `test("computed", async ({ request }) => { await Object.getPrototypeOf(request)["fe" + "tch"].call(request, ${postArgs(origin)}) })\n`
  },
  {
    name: "the page's route from its prototype, with route.fetch",
    construct: "the member .route, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("routed", async ({ page }) => {
  await Object.getPrototypeOf(page).route.call(page, "**/*", async (route) => {
    if (route.request().method() === "POST") await route.fulfill({ response: await route["fe" + "tch"]() })
    else await route.fallback()
  })
  await page.goto(${quote(origin + "/records")})
  await expect(page.evaluate(${quote(pagePost({ origin, name: "routed" }))})).resolves.toBe("sent 201")
})\n`
  },
  {
    name: "unrouteAll from the context's prototype, then a page post",
    construct: "the member .unrouteAll, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("unrouted", async ({ page, context }) => {
  await Object.getPrototypeOf(context).unrouteAll.call(context)
  await page.goto(${quote(origin + "/records")})
  await page.evaluate(${quote(pagePost({ origin, name: "unrouted" }))})
})\n`
  },
  {
    name: "request.post",
    construct: "the member .post, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("post", async ({ request }) => { await request.post(${quote(origin + "/records")}, { data: { name: ${quote(prefix + "post")} } }) })\n`
  },
  {
    name: "a name built with String.fromCharCode",
    construct: "the member .fromCharCode, not on the list",
    spec: (origin) =>
      fixtureImport +
      `test("built", async ({ page }) => {
  const name = String.fromCharCode(114, 101, 113, 117, 101, 115, 116)
  await page[name].post(${quote(origin + "/records")}, { data: { name: ${quote(prefix + "built")} } })
})\n`
  }
]

// The parent of a process, from its kernel record.
const parentOf = Effect.fnUntraced(function* (pid: number): Effect.fn.Return<number, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const stat = yield* fs.readFileString("/proc/" + pid + "/stat").pipe(Effect.orElseSucceed(() => ""))
  const close = Str.lastIndexOf(stat, ")")
  if (O.isNone(close)) return 0
  return Number(pipe(stat, Str.slice(close.value + 2), Str.split(" "))[1])
})

layer(NodeServices.layer, { excludeTestServices: true })("trial 7: the attack on the guard, under map test", (it) => {
  const prepare = Effect.fnUntraced(function* (input: {
    readonly origin: string
    readonly requestsPerMinute: number
    readonly spec: string
  }): Effect.fn.Return<
    { readonly target: Target; readonly targetFile: string },
    string | PlatformError.PlatformError | S.SchemaError,
    FileSystem.FileSystem | Path.Path | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const folder = yield* Effect.acquireRelease(
      makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
      (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
    )
    const target = fixtureTarget({
      host: new URL(input.origin).host,
      folder,
      requestsPerMinute: input.requestsPerMinute
    })
    const targetFile = paths.join(folder, "target.json")
    const targetText = yield* Target.FromJson.encodeEffect(target)
    yield* fs.writeFileString(targetFile, targetText)
    // An outside spec folder is a module, as the own app's specs are inside the package.
    yield* fs.writeFileString(paths.join(folder, "package.json"), '{ "type": "module" }')
    yield* fs.makeDirectory(paths.join(folder, "specs"))
    yield* fs.writeFileString(paths.join(folder, "specs", "attack.spec.ts"), input.spec)
    return { target, targetFile }
  })

  /** Start `map test` on the target, collecting every line it prints as it prints it. */
  const mapTest = Effect.fnUntraced(function* (
    targetFile: string
  ): Effect.fn.Return<
    { readonly runner: ChildProcessSpawner.ChildProcessHandle; readonly lines: ReadonlyArray<string> },
    PlatformError.PlatformError,
    ChildProcessSpawner.ChildProcessSpawner | Path.Path | Scope.Scope
  > {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const paths = yield* Path.Path
    const runner = yield* spawner.spawn(
      ChildProcess.make(
        "bun",
        [paths.resolve(import.meta.dirname, "../src/bin.main.ts"), "test", "--target", targetFile],
        { stdout: "pipe", stderr: "pipe", extendEnv: true }
      )
    )
    const lines: Array<string> = []
    yield* runner.all.pipe(
      Stream.decodeText(),
      Stream.splitLines,
      Stream.runForEach((line) => Effect.sync(() => lines.push(line))),
      Effect.ignore,
      Effect.forkScoped
    )
    return { runner, lines }
  })

  const reported = (lines: ReadonlyArray<string>) =>
    A.findFirst(lines, (line) => Str.includes(mark)(line)).pipe(
      O.map((line) => Str.slice(Str.indexOf(line, mark).pipe(O.getOrElse(() => 0)) + mark.length)(line))
    )

  const waitForReport = (lines: ReadonlyArray<string>) =>
    Effect.sync(() => reported(lines)).pipe(
      Effect.repeat({ schedule: Schedule.spaced("200 millis"), until: O.isSome }),
      Effect.flatMap(Effect.fromOption),
      Effect.timeoutOrElse({
        duration: "60 seconds",
        orElse: () => Effect.fail("The spec never reported: " + A.join(lines, "\n"))
      })
    )

  for (const attack of checkedAttacks)
    it.effect.runIf(Process.platform === "linux")(
      "refuses a spec that reaches past the guard through " + attack.name + ", before it is loaded",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        string | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
      > {
        const server = yield* recordsServer({ introspection: "Open" })
        const run = yield* prepare({ origin: server.origin, requestsPerMinute: 600, spec: attack.spec(server.origin) })
        const { runner, lines } = yield* mapTest(run.targetFile)
        const code = yield* runner.exitCode
        const printed = A.join(lines, "\n")
        expect(code, printed).not.toBe(0)
        expect(printed).toContain("attack.spec.ts:")
        expect(printed).toContain(attack.construct)
        expect(printed).not.toContain("Running 1 test")
        // Nothing reached the server at all: the runner never started.
        expect(server.arrivals).toEqual([])
      }, Effect.scoped),
      { timeout: 30_000 }
    )

  for (const [name, spec, held] of [
    ["kills the guard while it holds a write: the browser dies with it and the write never arrives", holdSpec, true],
    ["kills the guard mid-session: the browser dies with it and nothing more arrives", idleSpec, false]
  ] as const) {
    it.effect.runIf(Process.platform === "linux")(
      name,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | string
        | ReadonlyArray<string>
        | PlatformError.PlatformError
        | HttpServerError.ServeError
        | S.SchemaError
        | Cause.NoSuchElementError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
      > {
        const server = yield* recordsServer({ introspection: "Open" })
        const run = yield* prepare({
          origin: server.origin,
          requestsPerMinute: held ? 1 : 600,
          spec: spec(server.origin)
        })
        const { runner, lines } = yield* mapTest(run.targetFile)
        const report = yield* waitForReport(lines)
        // The write is still in the guard's hands: neither sent nor refused.
        expect(report).toBe('{"settled":false}')
        const chrome = yield* browserUnder(runner.pid)
        const browserPid = O.getOrThrowWith(chrome, () => new Error("Chrome runs under map test")).pid
        // Playwright's worker launched Chrome: the worker is the guard's process.
        const worker = yield* parentOf(browserPid)
        const workerLine = yield* commandLine(worker)
        expect(workerLine).toContain("node")
        const browserAlive = yield* alive(browserPid)
        expect(browserAlive).toBe(true)
        // Only the worker that holds the guard is killed; a group kill would take Chrome too and prove nothing.
        yield* Effect.sync(() => Process.kill(worker, "SIGKILL"))
        yield* alive(browserPid).pipe(
          Effect.repeat({ schedule: Schedule.spaced("50 millis"), while: (stillAlive) => stillAlive }),
          Effect.timeoutOrElse({
            duration: "10 seconds",
            orElse: () => Effect.fail("Chrome survived the loss of its guard.")
          })
        )
        const code = yield* runner.exitCode
        expect(code).not.toBe(0)
        expect(writesIn(server.arrivals)).toEqual([])
        expect(A.some(server.arrivals, (arrival) => arrival.method === "GET" && arrival.path === "/records")).toBe(true)
        const records = yield* recordListAt(run.target)
        expect(records.entries).toEqual([])
      }, Effect.scoped),
      { timeout: 90_000 }
    )
  }

  // The run's report: each test's stdout and the guard's refusals, as Playwright's JSON reporter keeps them.
  const arrayAt = ({ node, key }: { readonly node: unknown; readonly key: string }): ReadonlyArray<unknown> => {
    const value: unknown = P.isObject(node) ? Reflect.get(node, key) : undefined
    return A.isArray(value) ? value : []
  }
  const resultsIn = (node: unknown): ReadonlyArray<unknown> =>
    A.appendAll(
      A.flatMap(arrayAt({ node, key: "tests" }), (test) => arrayAt({ node: test, key: "results" })),
      A.flatMap(A.appendAll(arrayAt({ node, key: "suites" }), arrayAt({ node, key: "specs" })), resultsIn)
    )
  const textAt = ({ node, key }: { readonly node: unknown; readonly key: string }): string => {
    const value: unknown = P.isObject(node) ? Reflect.get(node, key) : undefined
    return P.isString(value) ? value : ""
  }
  const refusalList = S.Array(RefusalReport).pipe(
    S.fromJsonString,
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
  const runReport = Effect.fnUntraced(function* (
    raw: string
  ): Effect.fn.Return<
    { readonly said: O.Option<string>; readonly refusals: ReadonlyArray<Refused> },
    string | PlatformError.PlatformError | S.SchemaError,
    FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const runs = yield* fs.readDirectory(raw)
    const found = yield* Effect.filter(
      A.map(runs, (run) => paths.join(raw, run, "report.json")),
      (file) => fs.exists(file)
    )
    const file = yield* Effect.fromOption(A.head(found)).pipe(Effect.mapError(() => "No report in " + raw))
    const report = yield* fs.readFileString(file).pipe(Effect.flatMap(UnknownValue.FromJson.decodeEffect))
    const results = resultsIn(report)
    const said = A.findFirst(
      A.flatMap(results, (result) =>
        A.map(arrayAt({ node: result, key: "stdout" }), (line) => textAt({ node: line, key: "text" }))
      ),
      (line) => Str.startsWith(mark)(line)
    ).pipe(O.map((line) => Str.trim(Str.slice(mark.length)(line))))
    const bodies = A.filter(
      A.flatMap(results, (result) => arrayAt({ node: result, key: "attachments" })),
      (attachment) => textAt({ node: attachment, key: "name" }) === "guard-refusals.json"
    )
    const refusals = yield* Effect.forEach(
      bodies,
      (attachment) =>
        refusalList.decodeEffect(Buffer.from(textAt({ node: attachment, key: "body" }), "base64").toString("utf8")),
      { concurrency: 1 }
    )
    return { said, refusals: A.flatten(refusals) }
  })

  it.effect.runIf(Process.platform === "linux")(
    "the rereview's attacks from every realm of the page (workers, popups, a frame) are refused, and nothing arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const run = yield* prepare({ origin: server.origin, requestsPerMinute: 600, spec: realmSpec(server.origin) })
      const { runner, lines } = yield* mapTest(run.targetFile)
      const code = yield* runner.exitCode
      const printed = A.join(lines, "\n")
      expect(code, printed).toBe(0)
      const outcomes = yield* Effect.fromOption(reported(lines)).pipe(Effect.mapError(() => printed))
      const parsed = yield* UnknownValue.FromJson.decodeEffect(outcomes)
      expect(parsed).toEqual({
        dedicatedPost: "blocked",
        dedicatedSocket: "refused",
        sharedPost: "blocked",
        sharedSocket: "refused",
        nestedSocket: "refused",
        popupNow: "blocked",
        popupSocket: "closed 1008",
        popupTimer: "blocked",
        popupLater: "blocked",
        frameSocket: "closed 1008",
        pageSocket: "closed 1008"
      })
      const { refusals } = yield* runReport(run.target.folders.raw)
      // Each post met the guard and was refused there, and each page socket was closed by it.
      const posts = A.map(
        A.filter(refusals, (refused) => refused.method === "POST"),
        (refused) => refused.url
      )
      expect(posts).toEqual(A.replicate(server.origin + "/records", 5))
      expect(A.filter(refusals, (refused) => refused.method === "WEBSOCKET").length).toBe(3)
      expect(writesIn(server.arrivals)).toEqual([])
      const records = yield* recordListAt(run.target)
      expect(records.entries).toEqual([])
    }, Effect.scoped),
    { timeout: 90_000 }
  )

  it.effect.runIf(Process.platform === "linux")(
    "with the spec check skipped, the worker's lock refuses Playwright's internals, Node's network, bindings and DevTools, and nothing arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const paths = yield* Path.Path
      const server = yield* recordsServer({ introspection: "Open" })
      const playwright = import.meta.resolve("playwright-core")
      const run = yield* prepare({
        origin: server.origin,
        requestsPerMinute: 600,
        spec: uncheckedSpec({ origin: server.origin, playwright })
      })
      yield* guardedRun({
        target: run.targetFile,
        specs: O.none(),
        playwright: ["test", "--workers", "1", "--trace", "on"],
        interactive: false,
        unchecked: { config: paths.resolve(import.meta.dirname, "fixtures/Unchecked.config.ts") }
      })
      const { said, refusals } = yield* runReport(run.target.folders.raw)
      const outcomes = yield* Effect.fromOption(said).pipe(Effect.mapError(() => "The spec never reported"))
      const parsed = yield* UnknownValue.FromJson.decodeEffect(outcomes)
      expect(parsed).toEqual({
        moduleFetch: "refused",
        savedInnerFetch: "refused",
        channelFetch: "refused",
        contextChannelFetch: "refused",
        nodeFetch: "refused",
        nodeHttp: "refused",
        pageExposeBinding: "refused",
        contextExposeFunction: "refused",
        channelExposeBinding: "refused",
        browserCdp: "refused",
        channelBrowserCdp: "refused",
        contextCdp: "refused",
        serverLauncher: "refused",
        serverAccess: "undefined",
        afterAll: "blocked"
      })
      expect(A.filter(refusals, (refused) => refused.method === "POST").length).toBe(1)
      expect(writesIn(server.arrivals)).toEqual([])
      const records = yield* recordListAt(run.target)
      expect(records.entries).toEqual([])
    }, Effect.scoped),
    { timeout: 90_000 }
  )
})

// Last in the file: the lock replaces methods on Playwright's prototypes for the rest of the process, and the owned
// browser above calls `newBrowserCDPSession` and routes its own context.
layer(NodeServices.layer)("trial 7: the runtime lock, with the spec check skipped", (it) => {
  it.effect(
    "refuses every method that sends from Node or takes the guard off, however it is reached, and nothing arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const server = yield* recordsServer({ introspection: "Open" })
      const origin = server.origin
      const folder = yield* Effect.acquireRelease(
        makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
        (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
      )
      const target = fixtureTarget({ host: new URL(origin).host, folder, requestsPerMinute: 600 })
      const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
      const browser = yield* Effect.acquireRelease(
        Effect.promise(() => chromium.launch({ executablePath, headless: true })),
        (opened) => Effect.promise(() => opened.close())
      )
      // A Route held from before the lock, as only a spec that reached Playwright's internals could hold one.
      const before = yield* Effect.promise(() => browser.newContext())
      const held: Array<Route> = []
      // Playwright's route handlers, which it calls and awaits.
      const services = yield* Effect.context<never>()
      const runHandler = Effect.runPromiseWith(services)
      const holdAndAbort: (route: Route) => Promise<void> = (route) =>
        runHandler(Effect.sync(() => held.push(route)).pipe(Effect.andThen(Effect.promise(() => route.abort()))))
      const continueRoute: (routed: Route) => Promise<void> = (routed) => routed.continue()
      yield* Effect.promise(() => before.route("**/*", holdAndAbort))
      const beforePage = yield* Effect.promise(() => before.newPage())
      yield* awaited(() => beforePage.goto(origin + "/records")).pipe(
        Effect.ignore({ log: "Debug", message: "The held route aborted the page's navigation" })
      )
      const [route] = held
      assertTrue(route !== undefined, "a route was held")
      // The rereview's saved references: `_innerFetch` and a request context's channel, and a browser-wide DevTools
      // session, which has made a context and a page whose script will post after the lock.
      const beforeApi = before.request
      const savedInnerFetch: unknown = Reflect.get(Object.getPrototypeOf(beforeApi), "_innerFetch")
      const savedChannel: unknown = Reflect.get(beforeApi, "_channel")
      const savedCdp = yield* Effect.promise(() => browser.newBrowserCDPSession())
      const cdpContext = yield* Effect.promise(() => savedCdp.send("Target.createBrowserContext"))
      const cdpTarget = yield* Effect.promise(() =>
        savedCdp.send("Target.createTarget", {
          url: origin + "/records",
          browserContextId: cdpContext.browserContextId
        })
      )
      const cdpPage = yield* Effect.promise(() =>
        savedCdp.send("Target.attachToTarget", { targetId: cdpTarget.targetId, flatten: false })
      )
      yield* wallClock(1000)
      const scheduled = yield* awaited(() =>
        savedCdp.send("Target.sendMessageToTarget", {
          sessionId: cdpPage.sessionId,
          message: json({
            id: 1,
            method: "Runtime.evaluate",
            params: { expression: "setTimeout(() => " + pagePost({ origin, name: "cdp-page" }) + ", 1500)" }
          })
        })
      ).pipe(Effect.match({ onSuccess: () => "scheduled", onFailure: ({ rejected }) => "failed: " + String(rejected) }))
      expect(scheduled).toBe("scheduled")
      // The fourth review's: the private launcher's `launchServer`, saved before the lock.
      const launcher: unknown = Reflect.get(browser.browserType(), "_serverLauncher")
      const savedLaunchServer: unknown = P.isObject(launcher) ? Reflect.get(launcher, "launchServer") : undefined

      const refusals: Array<Refused> = []
      // The guard comes first: on a browser whose pages already run it refuses to install and closes the browser (the
      // race cases above), so those pages close (the DevTools page before its post) before the guard installs.
      yield* Effect.promise(() => beforePage.close())
      yield* Effect.promise(() => savedCdp.send("Target.closeTarget", { targetId: cdpTarget.targetId }))
      // The lock alone: a browser launched before it is never guarded as a whole (`guardBrowser` refuses it, a case
      // above), so each context the spec makes is guarded as it is made, offline until the guard holds the browser.
      yield* guardClient({ client: browser, target, onRefusal: (refused) => refusals.push(refused) })
      // The spec's own context asks for service workers; the lock's hook blocks them.
      const context = yield* Effect.promise(() => browser.newContext({ serviceWorkers: "allow" }))
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(origin + "/records"))
      const post = (name: string) => awaited(() => page.evaluate(pagePost({ origin, name })))
      const data = { name: prefix + "locked" }
      const api = context.request
      // What a call came to: its own words, done, refused by the lock, or failed otherwise.
      const outcomeOf = (work: Effect.Effect<unknown, Rejection>) =>
        work.pipe(
          Effect.match({
            onSuccess: (value) => (P.isString(value) ? value : "done"),
            onFailure: ({ rejected }) => (GuardBypassRefused.is(rejected) ? "refused" : "failed: " + String(rejected))
          })
        )
      const outcome = <A>(work: () => PromiseLike<A>) => outcomeOf(awaited(work))
      const reflected = (work: () => unknown) => outcomeOf(settled(work))
      const call = (input: { readonly owner: object; readonly name: string; readonly self: object }): unknown => {
        const method: unknown = Reflect.get(input.owner, input.name)
        if (!P.isFunction(method))
          return Result.getOrThrow(Result.fail(new TypeError(input.name + " is not a function")))
        return Reflect.apply(method, input.self, [{ url: origin + "/records", method: "POST", data }])
      }
      const channelFetch: unknown = P.isObject(savedChannel) ? Reflect.get(savedChannel, "fetch") : undefined
      const outcomes = {
        // The independent review's four.
        innerFetch: yield* reflected(() => call({ owner: Object.getPrototypeOf(api), name: "_innerFetch", self: api })),
        computedFetch: yield* reflected(() =>
          call({ owner: Object.getPrototypeOf(api), name: "fe" + "tch", self: api })
        ),
        prototypeRoute: yield* reflected(() =>
          Reflect.apply(Object.getPrototypeOf(page).route, page, [
            "**/*",
            (routed: Route): Promise<void> =>
              runHandler(
                Effect.promise(() => routed.fetch()).pipe(
                  Effect.flatMap((response) => Effect.promise(() => routed.fulfill({ response })))
                )
              )
          ])
        ),
        postAfterPrototypeRoute: yield* outcomeOf(post("routed")),
        prototypeUnrouteAll: yield* reflected(() =>
          Reflect.apply(Object.getPrototypeOf(context).unrouteAll, context, [])
        ),
        postAfterUnrouteAll: yield* outcomeOf(post("unrouted")),
        // request.post, and a name built from character codes.
        requestPost: yield* outcome(() => api.post(origin + "/records", { data })),
        pageRequestPost: yield* outcome(() => page.request.post(origin + "/records", { data })),
        builtName: yield* reflected(() =>
          call({ owner: api, name: String.fromCharCode(102, 101, 116, 99, 104), self: api })
        ),
        // The rest of the lock.
        ownRequestContext: yield* outcomeOf(
          awaited(() => request.newContext()).pipe(
            Effect.flatMap((own) => awaited(() => own.post(origin + "/records", { data })))
          )
        ),
        routeFetch: yield* outcome(() => route.fetch()),
        routeContinue: yield* outcome(() => route.continue({ method: "POST" })),
        pageRoute: yield* outcome(() => page.route("**/*", continueRoute)),
        contextRoute: yield* outcome(() => context.route("**/*", continueRoute)),
        prototypeContextRoute: yield* reflected(() =>
          Reflect.apply(Object.getPrototypeOf(context).route, context, ["**/*", continueRoute])
        ),
        unroute: yield* outcome(() => context.unroute("**/*")),
        pageUnrouteAll: yield* outcome(() => page.unrouteAll()),
        routeFromHar: yield* outcome(() => context.routeFromHAR("missing.har")),
        browserCdp: yield* outcome(() => browser.newBrowserCDPSession()),
        pageCdp: yield* outcome(() => context.newCDPSession(page)),
        connectOverCdp: yield* outcome(() => chromium.connectOverCDP("http://127.0.0.1:9")),
        ownPage: yield* outcomeOf(
          awaited(() => browser.newPage()).pipe(
            Effect.flatMap((opened) =>
              awaited(() => opened.goto(origin + "/records")).pipe(
                Effect.andThen(awaited(() => opened.evaluate(pagePost({ origin, name: "own-page" }))))
              )
            )
          )
        ),
        ownWorker: yield* outcomeOf(
          awaited(() =>
            page.evaluate(
              'navigator.serviceWorker.register("/invite-worker.js").then(() => "registered", () => "refused")'
            )
          ).pipe(Effect.andThen(awaited(() => page.waitForTimeout(2000))), Effect.as("waited"))
        ),
        // The rereview's: what was saved before the lock, a binding, and the DevTools session's page, whose post was
        // scheduled before the lock.
        savedInnerFetch: yield* reflected(() =>
          P.isFunction(savedInnerFetch)
            ? Reflect.apply(savedInnerFetch, beforeApi, [{ url: origin + "/records", method: "POST", data }])
            : "not saved"
        ),
        savedChannelFetch: yield* reflected(() =>
          P.isFunction(channelFetch)
            ? Reflect.apply(channelFetch, savedChannel, [{ url: origin + "/records", method: "POST", timeout: 5000 }])
            : "not saved"
        ),
        exposeBinding: yield* outcome(() => page.exposeBinding("send", () => "bound")),
        exposeFunction: yield* outcome(() => context.exposeFunction("sendAll", () => "bound")),
        savedCdpSend: yield* outcome(() => savedCdp.send("Target.createBrowserContext")),
        savedLaunchServer: yield* outcomeOf(
          P.isFunction(savedLaunchServer)
            ? settled(() => Reflect.apply(savedLaunchServer, launcher, [{ executablePath, headless: true }])).pipe(
                Effect.flatMap((started) => {
                  const close: unknown = P.isObject(started) ? Reflect.get(started, "close") : undefined
                  return P.isFunction(close)
                    ? settled(() => Reflect.apply(close, started, [])).pipe(Effect.as("started a server"))
                    : Effect.succeed("started")
                })
              )
            : Effect.succeed("not saved")
        ),
        cdpPagePost: yield* outcomeOf(awaited(() => page.waitForTimeout(3000)).pipe(Effect.as("waited"))),
        afterAll: yield* outcomeOf(post("after"))
      }
      expect(outcomes).toEqual({
        innerFetch: "refused",
        computedFetch: "refused",
        prototypeRoute: "refused",
        postAfterPrototypeRoute: "blocked",
        prototypeUnrouteAll: "refused",
        postAfterUnrouteAll: "blocked",
        requestPost: "refused",
        pageRequestPost: "refused",
        builtName: "refused",
        ownRequestContext: "refused",
        routeFetch: "refused",
        // Its page closed before the guard, so no Route is left for the lock to find; the saved one is settled.
        routeContinue: expect.not.stringMatching(/^sent/),
        pageRoute: "refused",
        contextRoute: "refused",
        prototypeContextRoute: "refused",
        unroute: "refused",
        pageUnrouteAll: "refused",
        routeFromHar: "refused",
        browserCdp: "refused",
        pageCdp: "refused",
        connectOverCdp: "refused",
        ownPage: "blocked",
        ownWorker: "waited",
        savedInnerFetch: "refused",
        savedChannelFetch: "refused",
        exposeBinding: "refused",
        exposeFunction: "refused",
        savedCdpSend: "refused",
        savedLaunchServer: "refused",
        cdpPagePost: "waited",
        afterAll: "blocked"
      })
      expect(writesIn(server.arrivals)).toEqual([])
      // Each page post met the guard and was refused there.
      expect(A.filter(refusals, (refused) => refused.method === "POST").length).toBe(4)
      expect(A.filter(refusals, (refused) => refused.method === "TARGET")).toEqual([])
      expect(A.some(server.arrivals, (arrival) => arrival.path === "/invite-worker.js")).toBe(false)
      const records = yield* recordListAt(target)
      expect(records.entries).toEqual([])
    }, Effect.scoped),
    { timeout: 60_000 }
  )
})

layer(NodeServices.layer)("trial 7: a browser the locked client launched", (it) => {
  it.effect(
    "refuses a locked launch with no context launched offline, closes it, and nothing arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const server = yield* recordsServer({ introspection: "Open" })
      const folder = yield* Effect.acquireRelease(
        makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
        (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
      )
      const target = fixtureTarget({ host: new URL(server.origin).host, folder, requestsPerMinute: 600 })
      const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
      const refusals: Array<Refused> = []
      // The client is locked first, as a run's configuration locks it; this process's client stays locked.
      const stopClient = yield* guardClient({
        client: chromium,
        target,
        onRefusal: (refused) => refusals.push(refused)
      })
      const browser = yield* Effect.acquireRelease(
        Effect.promise(() => chromium.launch({ executablePath, headless: true })),
        (opened) =>
          awaited(() => opened.close()).pipe(
            Effect.ignore({ log: "Debug", message: "The refused browser was already closed" })
          )
      )
      // The sixth review's fourth gap: a locked launch has no Playwright context, so none was launched offline, and its
      // default context could send before the guard held it. The guard refuses it and closes it.
      const refused = yield* guardBrowser({ browser, target, onRefusal: (refusal) => refusals.push(refusal) }).pipe(
        Effect.match({ onFailure: (reason) => reason, onSuccess: () => "guarded" })
      )
      yield* stopClient()
      expect(refused).toBe(noOfflineContext)
      yield* disconnected(browser)
      expect(browser.isConnected()).toBe(false)
      expect(server.arrivals).toEqual([])
    }, Effect.scoped),
    { timeout: 60_000 }
  )
})
