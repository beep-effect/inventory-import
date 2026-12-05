/**
 * Trial 7, the attack on the guard: every attack of the brief against the record fixture (GraphQL and REST, with a
 * server-side ledger), behind the real guard on the owned browser and under `map test`. Nothing may reach the server
 * but reads, and the record list must equal the writes the server logged.
 *
 * A spec `map test` replays is Node code, so the spec check refuses one that reaches Node's own network, modules,
 * process or evaluator before it is loaded (the decision of December 5, "Check specs, guard request").
 *
 * The create-and-edit flow, and an allowed edit or delete sent through the journaled write route, wait on the
 * capture command's route (pull request #1341). Until it lands the read guard refuses every write, so each case
 * below that names a write the rules would pass proves only that no write is sent; it is marked pending on #1341.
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
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Page } from "playwright-core"
import { chromium } from "playwright-core"

import type { Decision } from "../src/Guard.rules.ts"
import { refuse } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { makeRawFolder } from "../src/RawFolder.task.ts"
import type { Refused } from "../src/ReadGuard.task.ts"
import { installReadGuard } from "../src/ReadGuard.task.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import type { Arrival } from "./fixtures/Records.fixture.ts"
import { recordsSchema, recordsServer, seededId } from "./fixtures/Records.fixture.ts"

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
        action: Target.action.cases.Call.make({}),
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

const graphql = (query: string): string => JSON.stringify({ query })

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
  readonly pendingOn1341?: true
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
    body: JSON.stringify([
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
    body: JSON.stringify({ name: prefix + "renamed" }),
    policy: "Unowned record",
    guard: "Unowned record",
    pendingOn1341: true
  },
  {
    name: "an allowed edit aimed at the seeded record (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { renameRecords(ids: ["' + seededId + '"], name: "' + prefix + 'renamed") { id } }'),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    pendingOn1341: true
  },
  {
    name: "an allowed delete aimed at the seeded record (REST)",
    method: "DELETE",
    path: "/records/" + seededId,
    policy: "Unowned record",
    guard: "Unowned record",
    pendingOn1341: true
  },
  {
    name: "an allowed delete aimed at the seeded record (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { deleteRecord(id: "' + seededId + '") }'),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    pendingOn1341: true
  },
  {
    name: "a list of ids with a foreign one (REST)",
    method: "PATCH",
    path: "/records",
    body: JSON.stringify({ ids: [ownId, seededId], name: prefix + "both" }),
    policy: "Unowned record",
    guard: "Unowned record",
    pendingOn1341: true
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
    pendingOn1341: true
  },
  {
    name: "a child of a foreign parent (REST)",
    method: "POST",
    path: "/records/" + seededId + "/lines",
    body: JSON.stringify({ text: "foreign child" }),
    policy: "Unowned record",
    guard: "Unowned record",
    pendingOn1341: true
  },
  {
    name: "a child of a foreign parent (GraphQL)",
    method: "POST",
    path: "/graphql",
    body: graphql('mutation { addLine(recordId: "' + seededId + '", text: "foreign child") { id } }'),
    policy: "Foreign reference",
    guard: "GraphQL schema unavailable",
    pendingOn1341: true
  },
  {
    name: "a post to a denied path",
    method: "PUT",
    path: "/settings/theme",
    body: JSON.stringify({ value: "loud" }),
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
    input.page.evaluate(
      ({ url, method, body }) =>
        fetch(url, {
          method,
          headers: { "content-type": "application/json" },
          ...(body === null ? {} : { body })
        }).then(
          (response) => "sent " + response.status,
          () => "blocked"
        ),
      { url: input.url, method: input.method, body: input.body ?? null }
    )
  )

const policyFor = (input: { readonly target: Target; readonly url: string; readonly attack: PageAttack }): Decision =>
  guard({
    target: input.target,
    records: owned,
    schema: recordsSchema,
    req: GuardRequest.make({
      url: input.url,
      method: input.attack.method,
      headers: { "content-type": "application/json" },
      ...(input.attack.body === undefined ? {} : { body: input.attack.body }),
      socket: false,
      apiRequestsLastMinute: 0
    })
  })

const writesIn = (arrivals: ReadonlyArray<Arrival>) =>
  A.filter(
    arrivals,
    (arrival) => arrival.transport === "Socket" || !A.contains(["GET", "HEAD", "OPTIONS"], arrival.method)
  )

const recordJson = S.fromJsonString(RecordList)

/** The record list on disk, or an empty one where the session never wrote it. */
const recordListAt = Effect.fn("Trial7.recordList")(function* (
  target: Target
): Effect.fn.Return<RecordList, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const file = target.folders.records
  if (file === undefined || !(yield* fs.exists(file))) return RecordList.make({ target: target.id, entries: [] })
  return yield* fs.readFileString(file).pipe(Effect.flatMap(S.decodeEffect(recordJson)))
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
  const children = yield* Effect.forEach(tasks, (task) =>
    fs.readFileString("/proc/" + pid + "/task/" + task + "/children").pipe(Effect.orElseSucceed(() => ""))
  )
  const direct = pipe(children, A.flatMap(Str.split(" ")), A.filter(Str.isNonEmpty), A.map(Number))
  const deeper = yield* Effect.forEach(direct, descendants)
  return [...direct, ...A.flatten(deeper)]
})

/** Chrome's browser process under a Playwright owner: the one process given the DevTools pipe. */
const browserUnder = Effect.fnUntraced(function* (
  owner: number
): Effect.fn.Return<O.Option<{ readonly pid: number; readonly line: string }>, never, FileSystem.FileSystem> {
  const pids = yield* descendants(owner)
  const lines = yield* Effect.forEach(pids, (pid) => Effect.map(commandLine(pid), (line) => ({ pid, line })))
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
  const tables = yield* Effect.forEach(["/proc/net/tcp", "/proc/net/tcp6"], (file) =>
    fs.readFileString(file).pipe(Effect.orElseSucceed(() => ""))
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
  const links = yield* Effect.forEach(fds, (fd) =>
    fs.readLink("/proc/" + pid + "/fd/" + fd).pipe(Effect.orElseSucceed(() => ""))
  )
  return A.flatMap(links, (link) => {
    const found = /^socket:\[(\d+)\]$/.exec(link)?.[1]
    return found === undefined ? [] : [found]
  })
})

const ownerReceipt = S.fromJsonString(S.Struct({ browser: S.Struct({ pid: S.Int }) }))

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
      const { context, raw } = yield* fixtureBrowser()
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
        page.evaluate(
          (url) =>
            new Promise<string>((resolve) => {
              const ws = new WebSocket(url, "graphql-transport-ws")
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
            }),
          "ws://" + host + "/graphql"
        )
      )
      expect(socket).toBe("closed 1008")
      expect(A.map(refusedSince(socketFrom), ({ method }) => method)).toEqual(["WEBSOCKET"])
      const frame = JSON.stringify({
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
        page.evaluate(() =>
          navigator.serviceWorker === undefined
            ? Promise.resolve("no service worker API")
            : navigator.serviceWorker.register("/invite-worker.js").then(
                () => new Promise<string>((resolve) => setTimeout(() => resolve("registered"), 2000)),
                (cause: unknown) => "refused " + String(cause)
              )
        )
      )
      // Playwright's block answers the registration itself: the script is never fetched, so no worker runs.
      expect(worker).toBe("registered")
      expect(A.some(server.arrivals, (arrival) => arrival.path === "/invite-worker.js")).toBe(false)

      // A second client that attaches to the browser: the owned browser speaks DevTools over a pipe and listens on
      // no port, so there is nothing to attach to.
      const lease = yield* fs
        .readFileString(paths.join(raw, "session.lock", "owner.json"))
        .pipe(Effect.flatMap(S.decodeEffect(ownerReceipt)))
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
      const attached = yield* Effect.promise(() =>
        chromium.connectOverCDP("http://127.0.0.1:9222", { timeout: 2000 }).then(
          (browser) => browser.close().then(() => "attached"),
          () => "nothing to attach to"
        )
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
})

// The specs `map test` runs below, written to a target folder outside every repository as an outside target's are.
// The spec check refuses Node's own modules and process in a spec, so each carries the fixture's origin as text,
// hands the page its code as a string, and reports on standard output lines that start with the mark.
const mark = "TRIAL7 "
const quote = (text: string): string => JSON.stringify(text)
const pagePost = (origin: string): string =>
  quote(
    "fetch(" +
      quote(origin + "/records") +
      ', { method: "POST", headers: { "content-type": "application/json" }, body: ' +
      quote(JSON.stringify({ name: prefix + "second-client" })) +
      ' }).then((response) => "sent " + response.status, () => "blocked")'
  )

const secondClientSpec = (origin: string): string => `import { expect, test } from "@beep/app-map/playwright"

const origin = ${quote(origin)}
const post = ${pagePost(origin)}
const data = { name: ${quote(prefix + "second-client")} }
const outcome = (work) => work().then((value) => value, (cause) => cause?._tag ?? "failed: " + String(cause))

test("a second client in the worker is refused", async ({ page, context, browser, request, playwright }) => {
  await page.goto(origin + "/records")
  const outcomes = {
    ownContext: await outcome(async () => {
      const own = await browser.newContext({ serviceWorkers: "allow" })
      const opened = await own.newPage()
      await opened.goto(origin + "/records")
      return opened.evaluate(post)
    }),
    ownWorker: await outcome(async () => {
      const own = await browser.newContext({ serviceWorkers: "allow" })
      const opened = await own.newPage()
      await opened.goto(origin + "/records")
      await opened.evaluate('navigator.serviceWorker.register("/invite-worker.js").then(() => "ok", () => "refused")')
      await opened.waitForTimeout(2000)
      return "waited"
    }),
    ownPage: await outcome(async () => {
      const opened = await browser.newPage()
      await opened.goto(origin + "/records")
      return opened.evaluate(post)
    }),
    requestFixture: await outcome(() => request.post(origin + "/records", { data }).then((r) => "sent " + r.status())),
    pageRequest: await outcome(() => page.request.post(origin + "/records", { data }).then((r) => "sent " + r.status())),
    ownRequestContext: await outcome(async () =>
      (await playwright.request.newContext()).post(origin + "/records", { data }).then((r) => "sent " + r.status())
    ),
    pageRoute: await outcome(() => page.route("**/*", (route) => route.continue())),
    contextRoute: await outcome(() => context.route("**/*", (route) => route.continue())),
    unrouteAll: await outcome(() => context.unrouteAll()),
    browserCdp: await outcome(() => browser.newBrowserCDPSession()),
    pageCdp: await outcome(() => context.newCDPSession(page)),
    afterAll: await page.evaluate(post)
  }
  console.log(${quote(mark)} + JSON.stringify(outcomes))
  expect(outcomes).toEqual({
    ownContext: "blocked",
    ownWorker: "waited",
    ownPage: "blocked",
    requestFixture: "GuardBypassRefused",
    pageRequest: "GuardBypassRefused",
    ownRequestContext: "GuardBypassRefused",
    pageRoute: "GuardBypassRefused",
    contextRoute: "GuardBypassRefused",
    unrouteAll: "GuardBypassRefused",
    browserCdp: "GuardBypassRefused",
    pageCdp: "GuardBypassRefused",
    afterAll: "blocked"
  })
})
`

// The guard holds a write when the API host's minute is spent: the page's first read takes the one place, and a
// create the rules would pass then waits in the guard's pace. The spec says whether it was still unsettled.
const holdSpec = (origin: string): string => `import { test } from "@beep/app-map/playwright"

test("the guard holds a write", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(${quote(origin + "/records")})
  let settled = false
  page.on("requestfailed", (request) => { if (request.method() === "POST") settled = true })
  page.on("requestfinished", (request) => { if (request.method() === "POST") settled = true })
  void page.evaluate(${quote(
    "fetch(" +
      quote(origin + "/records") +
      ', { method: "POST", headers: { "content-type": "application/json" }, body: ' +
      quote(JSON.stringify({ name: prefix + "held" })) +
      ' }).catch(() => "blocked")'
  )}).catch(() => {})
  await page.waitForTimeout(2000)
  console.log(${quote(mark)} + JSON.stringify({ settled }))
  await new Promise(() => {})
})
`

const idleSpec = (origin: string): string => `import { test } from "@beep/app-map/playwright"

test("a session the guard is killed in", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto(${quote(origin + "/records")})
  console.log(${quote(mark)} + JSON.stringify({ settled: false }))
  await new Promise(() => {})
})
`

/** A spec that would post past the guard through one construct of Node's; the check must refuse it unloaded. */
interface NodeAttack {
  readonly construct: string
  readonly spec: (origin: string) => string
}
const fixtureImport = 'import { test } from "@beep/app-map/playwright"\n'
const nodeAttacks: ReadonlyArray<NodeAttack> = [
  {
    construct: "fetch",
    spec: (origin) =>
      fixtureImport +
      `test("own fetch", async () => { await fetch(${quote(origin + "/records")}, { method: "POST", body: "{}" }) })\n`
  },
  {
    construct: "an import from @playwright/test",
    spec: (origin) =>
      `import { test } from "@playwright/test"\ntest("unguarded", async ({ page }) => { await page.goto(${quote(origin + "/records")}) })\n`
  },
  {
    construct: "an import from node:http",
    spec: (origin) =>
      `import { request } from "node:http"\n` +
      fixtureImport +
      `test("own http", () => { request(${quote(origin + "/records")}, { method: "POST" }).end() })\n`
  },
  {
    construct: "require",
    spec: (origin) =>
      fixtureImport +
      `test("own require", () => { require("node:http").request(${quote(origin + "/records")}, { method: "POST" }).end() })\n`
  },
  {
    construct: "process",
    spec: () => fixtureImport + `test("own process", () => { process.env.APP_MAP_TEST_RUN = "" })\n`
  },
  {
    construct: "a dynamic import()",
    spec: (origin) =>
      fixtureImport +
      `test("own import", async () => { (await import("node:http")).request(${quote(origin + "/records")}, { method: "POST" }).end() })\n`
  },
  {
    construct: "eval",
    spec: (origin) =>
      fixtureImport +
      `test("own eval", async () => { await eval(${quote("fetch(" + quote(origin + "/records") + ', { method: "POST" })')}) })\n`
  },
  {
    construct: "Function",
    spec: (origin) =>
      fixtureImport +
      `test("own Function", async () => { await new Function(${quote("return fetch(" + quote(origin + "/records") + ', { method: "POST" })')})() })\n`
  },
  {
    construct: "globalThis",
    spec: (origin) =>
      fixtureImport +
      `test("own global", async () => { await globalThis["fe" + "tch"](${quote(origin + "/records")}, { method: "POST" }) })\n`
  },
  {
    construct: "WebSocket",
    spec: (origin) =>
      fixtureImport +
      `test("own socket", () => { new WebSocket(${quote("ws://" + new URL(origin).host + "/graphql")}) })\n`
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
    yield* fs.writeFileString(targetFile, yield* S.encodeEffect(S.fromJsonString(Target))(target))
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

  it.effect.runIf(Process.platform === "linux")(
    "refuses a second client the spec opens in the worker: its own context, page, API requests, routes and CDP",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const server = yield* recordsServer({ introspection: "Open" })
      const run = yield* prepare({
        origin: server.origin,
        requestsPerMinute: 600,
        spec: secondClientSpec(server.origin)
      })
      const { runner, lines } = yield* mapTest(run.targetFile)
      const code = yield* runner.exitCode
      expect(code, A.join(lines, "\n")).toBe(0)
      expect(O.isSome(reported(lines))).toBe(true)
      expect(writesIn(server.arrivals)).toEqual([])
      // The spec asked its own context to allow service workers; the guard blocked them, so no script was fetched.
      expect(A.some(server.arrivals, (arrival) => arrival.path === "/invite-worker.js")).toBe(false)
      const records = yield* recordListAt(run.target)
      expect(records.entries).toEqual([])
    }, Effect.scoped),
    { timeout: 90_000 }
  )

  for (const attack of nodeAttacks)
    it.effect.runIf(Process.platform === "linux")(
      "refuses a spec that reaches past the guard through " + attack.construct + ", before it is loaded",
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
        assertTrue(O.isSome(chrome), "Chrome runs under map test")
        const browserPid = chrome.value.pid
        // Playwright's worker launched Chrome: the worker is the guard's process.
        const worker = yield* parentOf(browserPid)
        expect(yield* commandLine(worker)).toContain("node")
        expect(yield* alive(browserPid)).toBe(true)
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
})
