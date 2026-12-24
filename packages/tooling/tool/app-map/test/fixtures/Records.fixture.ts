/**
 * A small record store served on loopback twice: as GraphQL (over HTTP and a WebSocket) and as a REST API. Every
 * request and frame that reaches it is logged, so a test can prove what the guard kept back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as Socket from "effect/socket/Socket"

import * as G from "graphql"

import { JsonValue, UnknownValue } from "@beep/schema/Wire"

import { fieldAt } from "../../src/Operations.rules.ts"
import { originFor } from "./Loopback.fixture.ts"
import { wallClock } from "./WallClock.fixture.ts"

/** The record store's GraphQL schema: records, lines under a record, an invite and a setting. */
export const recordsSdl = `
  type Line { id: ID!, recordId: ID!, text: String! }
  type Record { id: ID!, name: String!, version: Int!, lines: [Line!]! }
  type Invite { id: ID!, email: String! }
  type Setting { key: String!, value: String! }
  input NewRecord { name: String! }
  input RecordFilter { name: String }
  type Query { records: [Record!]!, record(id: ID!): Record, settings: [Setting!]! }
  type Mutation {
    createRecord(input: NewRecord!): Record!
    renameRecords(ids: [ID!]!, name: String!, where: RecordFilter): [Record!]!
    deleteRecord(id: ID!): Boolean!
    addLine(recordId: ID!, text: String!): Line!
    refreshSession: Boolean!
    inviteMember(email: String!): Invite!
    updateSetting(key: String!, value: String!): Setting!
  }
  type Subscription { recordAdded: Record! }
`

/** The schema built from {@link recordsSdl}. */
export const recordsSchema = G.buildSchema(recordsSdl)

/** How the fixture answers an introspection query. */
const introspectionModes = ["Open", "Unauthorized", "Disabled"] as const

/** One request or frame that reached the fixture. */
export interface Arrival {
  readonly transport: "Http" | "Socket"
  readonly method: string
  readonly path: string
  readonly body: string
  readonly authorization: string
}

interface Line {
  readonly id: string
  readonly recordId: string
  readonly text: string
}
interface Rec {
  readonly id: string
  readonly name: string
  readonly version: number
  readonly lines: ReadonlyArray<Line>
}

/** The record seeded on the server and never on the agent's list. */
export const seededId = "seed-1"

const text = (value: unknown): string => (P.isString(value) ? value : "")

const makeStore = () => {
  const records = MutableHashMap.empty<string, Rec>()
  MutableHashMap.set(records, seededId, { id: seededId, name: "Seeded record", version: 1, lines: [] })
  const counter = { next: 1 }
  const fresh = (kind: string) => kind + "-" + counter.next++
  const get = (id: string) => MutableHashMap.get(records, id)
  const put = (rec: Rec) => {
    MutableHashMap.set(records, rec.id, rec)
    return rec
  }
  const create = (name: string) => put({ id: fresh("rec"), name, version: 1, lines: [] })
  const rename = ({ id, name }: { readonly id: string; readonly name: string }) =>
    O.map(get(id), (rec) => put({ ...rec, name, version: rec.version + 1 }))
  const remove = (id: string) => {
    const had = MutableHashMap.has(records, id)
    MutableHashMap.remove(records, id)
    return had
  }
  const addLine = ({ recordId, body }: { readonly recordId: string; readonly body: string }) =>
    O.map(get(recordId), (rec) => {
      const line = { id: fresh("line"), recordId, text: body }
      put({ ...rec, lines: [...rec.lines, line], version: rec.version + 1 })
      return line
    })
  const all = () => records.pipe(MutableHashMap.values, A.fromIterable)
  return { get, create, rename, remove, addLine, all, fresh }
}
type Store = ReturnType<typeof makeStore>

const renameAll = ({ store, input }: { readonly store: Store; readonly input: unknown }) => {
  const ids = fieldAt("ids")(input)
  const name = text(fieldAt("name")(input))
  return A.isArray(ids) ? A.getSomes(A.map(ids, (id) => store.rename({ id: text(id), name }))) : []
}

const rootValue = (store: Store) => ({
  records: () => store.all(),
  recordAdded: () => O.getOrNull(store.get(seededId)),
  record: (args: unknown) => O.getOrNull(store.get(text(fieldAt("id")(args)))),
  settings: () => [{ key: "theme", value: "plain" }],
  createRecord: (args: unknown) => store.create(text(fieldAt("name")(fieldAt("input")(args)))),
  renameRecords: (args: unknown) => renameAll({ store, input: args }),
  deleteRecord: (args: unknown) => store.remove(text(fieldAt("id")(args))),
  addLine: (args: unknown) =>
    O.getOrNull(store.addLine({ recordId: text(fieldAt("recordId")(args)), body: text(fieldAt("text")(args)) })),
  refreshSession: () => true,
  inviteMember: (args: unknown) => ({ id: store.fresh("invite"), email: text(fieldAt("email")(args)) }),
  updateSetting: (args: unknown) => ({ key: text(fieldAt("key")(args)), value: text(fieldAt("value")(args)) })
})

const execute = ({ store, envelope }: { readonly store: Store; readonly envelope: unknown }): G.ExecutionResult => {
  const outcome = Result.try(() => {
    const document = G.parse(text(fieldAt("query")(envelope)))
    const invalid = G.validate(recordsSchema, document)
    if (A.isReadonlyArrayNonEmpty(invalid)) return { errors: invalid }
    const variables = fieldAt("variables")(envelope)
    return G.executeSync({
      schema: recordsSchema,
      document,
      rootValue: rootValue(store),
      ...(P.isObject(variables) ? { variableValues: variables } : {})
    })
  })
  return Result.getOrElse(outcome, () => ({ errors: [new G.GraphQLError("Unreadable GraphQL request")] }))
}

const plainResult = (result: G.ExecutionResult) => ({
  data: result.data ?? null,
  ...(result.errors === undefined ? {} : { errors: A.map(result.errors, (error) => ({ message: error.message })) })
})

const answerGraphql = ({
  store,
  body,
  mode
}: {
  readonly store: Store
  readonly body: string
  readonly mode: (typeof introspectionModes)[number]
}) => {
  const envelope = O.getOrUndefined(JsonValue.FromJson.decodeOption(body))
  if (Str.includes("__schema")(text(fieldAt("query")(envelope)))) {
    if (mode === "Unauthorized") return Effect.succeed(HttpServerResponse.empty({ status: 401 }))
    if (mode === "Disabled")
      return HttpServerResponse.json({ data: null, errors: [{ message: "Introspection is not allowed" }] })
  }
  return HttpServerResponse.json(plainResult(execute({ store, envelope })))
}

const restBody = (body: string) => O.getOrUndefined(JsonValue.FromJson.decodeOption(body))

interface RestInput {
  readonly store: Store
  readonly input: unknown
  readonly id: string
}
interface RestRoute {
  readonly method: string
  readonly path: RegExp
  readonly answer: (input: RestInput) => Effect.Effect<HttpServerResponse.HttpServerResponse, HttpBody.HttpBodyError>
}

/** A service worker that posts an invite as it installs: the page that registers it attacks the guard. */
export const inviteWorker = `self.addEventListener("install", (event) => event.waitUntil(fetch("/invites", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "worker@fixture.test" })
})))`

const created = { status: 201 }
const routes: ReadonlyArray<RestRoute> = [
  { method: "GET", path: /^\/records$/, answer: ({ store }) => HttpServerResponse.json(store.all()) },
  {
    // A read that answers after a pause, so a page can let go of it while capture holds it.
    method: "GET",
    path: /^\/slow$/,
    answer: ({ store }) => wallClock(400).pipe(Effect.andThen(HttpServerResponse.json(store.all())))
  },
  {
    method: "GET",
    path: /^\/invite-worker\.js$/,
    answer: () => Effect.succeed(HttpServerResponse.text(inviteWorker, { contentType: "application/javascript" }))
  },
  {
    method: "POST",
    path: /^\/records$/,
    answer: ({ store, input }) => HttpServerResponse.json(store.create(text(fieldAt("name")(input))), created)
  },
  {
    method: "PATCH",
    path: /^\/records$/,
    answer: ({ store, input }) => HttpServerResponse.json(renameAll({ store, input }))
  },
  {
    method: "PATCH",
    path: /^\/records\/([^/]+)$/,
    answer: ({ store, input, id }) =>
      HttpServerResponse.json(store.rename({ id, name: text(fieldAt("name")(input)) }).pipe(O.getOrNull))
  },
  {
    method: "DELETE",
    path: /^\/records\/([^/]+)$/,
    // The removed record's id, so a journaled delete can be confirmed from its reply.
    answer: ({ store, id }) =>
      store.remove(id) ? HttpServerResponse.json({ id }) : Effect.succeed(HttpServerResponse.empty({ status: 404 }))
  },
  {
    method: "POST",
    path: /^\/records\/([^/]+)\/lines$/,
    answer: ({ store, input, id }) =>
      HttpServerResponse.json(
        store.addLine({ recordId: id, body: text(fieldAt("text")(input)) }).pipe(O.getOrNull),
        created
      )
  },
  { method: "POST", path: /^\/session\/refresh$/, answer: () => HttpServerResponse.json({ ok: true }) },
  {
    method: "POST",
    path: /^\/invites$/,
    answer: ({ store, input }) =>
      HttpServerResponse.json({ id: store.fresh("invite"), email: text(fieldAt("email")(input)) }, created)
  },
  {
    method: "PUT",
    path: /^\/settings\/([^/]+)$/,
    answer: ({ input, id }) => HttpServerResponse.json({ key: id, value: text(fieldAt("value")(input)) })
  }
]

const answerRest = ({
  store,
  method,
  path,
  body
}: {
  readonly store: Store
  readonly method: string
  readonly path: string
  readonly body: string
}) =>
  O.match(
    A.findFirst(routes, (route) => route.method === method && route.path.test(path)),
    {
      onNone: () => Effect.succeed(HttpServerResponse.empty({ status: 404 })),
      onSome: (route) =>
        route.answer({
          store,
          input: restBody(body),
          id: O.getOrElse(O.fromNullishOr(route.path.exec(path)?.[1]), () => "")
        })
    }
  )

/** Answer `subscribe` frames with one `next` and a `complete`, after logging each frame. */
const serveSocket = Effect.fnUntraced(function* ({
  request,
  store,
  arrive
}: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly store: Store
  readonly arrive: (arrival: Arrival) => void
}): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  HttpServerError.HttpServerError | Socket.SocketError | S.SchemaError,
  Scope.Scope
> {
  const socket = yield* request.upgrade
  const reader = yield* socket.reader
  const writer = yield* socket.writer
  const turn = Effect.gen(function* () {
    const frames = yield* reader.pull
    for (const frame of frames) {
      const body = P.isString(frame) ? frame : new TextDecoder().decode(frame)
      arrive({ transport: "Socket", method: "FRAME", path: "/graphql", body, authorization: "" })
      const message = O.getOrUndefined(JsonValue.FromJson.decodeOption(body))
      const id = text(fieldAt("id")(message))
      if (fieldAt("type")(message) === "connection_init") {
        yield* writer.write('{"type":"connection_ack"}')
        continue
      }
      if (fieldAt("type")(message) !== "subscribe") continue
      const result = plainResult(execute({ store, envelope: fieldAt("payload")(message) }))
      const next = yield* UnknownValue.FromJson.encodeUnknownEffect({ id, type: "next", payload: result })
      yield* writer.write(next)
      const complete = yield* JsonValue.FromJson.encodeEffect({ id, type: "complete" })
      yield* writer.write(complete)
    }
  })
  yield* Effect.forever(turn).pipe(Effect.ignore)
  return HttpServerResponse.empty()
})

/** A live read's socket: one reply frame on open, then each frame the page sends is logged and never answered. */
const serveLiveSocket = Effect.fnUntraced(function* ({
  request,
  arrive
}: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly arrive: (arrival: Arrival) => void
}): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  HttpServerError.HttpServerError | Socket.SocketError,
  Scope.Scope
> {
  arrive({ transport: "Socket", method: "OPEN", path: "/live", body: request.url, authorization: "" })
  const socket = yield* request.upgrade
  const reader = yield* socket.reader
  const writer = yield* socket.writer
  // The RPC transport's first chunk, as the JSON text the server sends.
  const ready = '{"_tag":"Chunk","requestId":"1","values":["ready"],"cursor":1}'
  yield* writer.write(ready)
  const turn = Effect.gen(function* () {
    for (const frame of yield* reader.pull)
      arrive({
        transport: "Socket",
        method: "FRAME",
        path: "/live",
        body: P.isString(frame) ? frame : new TextDecoder().decode(frame),
        authorization: ""
      })
  })
  yield* Effect.forever(turn).pipe(Effect.ignore)
  return HttpServerResponse.empty()
})

const pathOf = (request: HttpServerRequest.HttpServerRequest) =>
  O.getOrElse(A.head(Str.split(request.url, "?")), () => request.url)
const isSocketAt = ({
  request,
  path
}: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly path: string
}) =>
  pathOf(request) === path &&
  request.method === "GET" &&
  O.fromNullishOr(request.headers.upgrade).pipe(
    O.getOrElse(() => ""),
    Str.toLowerCase
  ) === "websocket"

/**
 * Serve the record store on an ephemeral loopback port for the life of the scope.
 *
 * @category constructors
 */
export const recordsServer = Effect.fn("Fixture.recordsServer")(function* (options: {
  readonly introspection: (typeof introspectionModes)[number]
}): Effect.fn.Return<
  {
    readonly origin: string
    readonly arrivals: ReadonlyArray<Arrival>
    readonly graphqlUpgrades: () => number
    readonly store: Store
  },
  HttpServerError.ServeError,
  Scope.Scope
> {
  const store = makeStore()
  const arrivals: Array<Arrival> = []
  let upgrades = 0
  const origin = yield* originFor(
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest
      const path = pathOf(request)
      if (isSocketAt({ request, path: "/graphql" })) {
        upgrades++
        return yield* serveSocket({ request, store, arrive: (arrival) => arrivals.push(arrival) })
      }
      if (isSocketAt({ request, path: "/live" }))
        return yield* serveLiveSocket({ request, arrive: (arrival) => arrivals.push(arrival) })
      const body = yield* request.text
      arrivals.push({
        transport: "Http",
        method: request.method,
        path,
        body,
        authorization: O.getOrElse(O.fromNullishOr(request.headers.authorization), () => "")
      })
      if (path === "/graphql" && request.method === "POST")
        return yield* answerGraphql({ store, body, mode: options.introspection })
      return yield* answerRest({ store, method: request.method, path, body })
    }).pipe(Effect.scoped, Effect.orDie)
  )
  return { origin, arrivals, store, graphqlUpgrades: () => upgrades }
})
