/**
 * The five kinds of rule, live: the records fixture served as GraphQL (over HTTP and a WebSocket) and as REST, every
 * request judged by the guard before it may leave, and the server's own log read for what arrived.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpMethod from "effect/http/HttpMethod"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as Socket from "effect/socket/Socket"

import { JsonValue } from "@beep/schema/Wire"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import type { Arrival } from "./fixtures/Records.fixture.ts"
import { recordsSchema, recordsServer, seededId } from "./fixtures/Records.fixture.ts"

type Failure =
  | HttpClientError.HttpClientError
  | HttpServerError.ServeError
  | Socket.SocketError
  | S.SchemaError
  | string
type Needs = Scope.Scope | HttpClient.HttpClient | Socket.WebSocketConstructor

const prefix = "Fixture1-"

const rule = ({
  address,
  action,
  fields
}: {
  readonly address: Target["rules"][number]["address"]
  readonly action: Target["rules"][number]["action"]
  readonly fields: ReadonlyArray<string>
}) => ({ address, action, fields, idFields: [] })
const graphql = (field: string) => Target.address.cases.Graphql.make({ field })
const http = ({ method, route }: { readonly method: HttpMethod.HttpMethod; readonly route: string }) =>
  Target.address.cases.Http.make({ method, route })
const { Create, Update, Delete, Child, Call } = Target.action.cases

const targetFor = (origin: string) => {
  const host = new URL(origin).host
  return Target.make({
    id: "records-fixture",
    hosts: [host],
    apiHost: host,
    graphqlPaths: ["/graphql"],
    denyPaths: [],
    prefix,
    pace: { requestsPerMinute: 1000, actionIntervalMs: 1 },
    capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [],
    folders: { raw: "/unused/raw", records: "/unused/records.json", lock: "/unused/lock", map: "/unused/map" },
    rules: [
      rule({
        address: graphql("createRecord"),
        action: Create.make({ nameField: "input.name" }),
        fields: ["input.name"]
      }),
      rule({ address: graphql("renameRecords"), action: Update.make({ idField: "ids" }), fields: ["ids", "name"] }),
      rule({ address: graphql("deleteRecord"), action: Delete.make({ idField: "id" }), fields: ["id"] }),
      rule({
        address: graphql("addLine"),
        action: Child.make({ parentField: "recordId" }),
        fields: ["recordId", "text"]
      }),
      rule({ address: graphql("refreshSession"), action: Call.make({ effect: "Write" }), fields: [] }),
      rule({
        address: http({ method: "POST", route: "/records" }),
        action: Create.make({ nameField: "body.name" }),
        fields: ["body.name"]
      }),
      rule({
        address: http({ method: "PATCH", route: "/records/:id" }),
        action: Update.make({ idField: "route.id" }),
        fields: ["route.id", "body.name"]
      }),
      rule({
        address: http({ method: "PATCH", route: "/records" }),
        action: Update.make({ idField: "body.ids" }),
        fields: ["body.ids", "body.name"]
      }),
      rule({
        address: http({ method: "DELETE", route: "/records/:id" }),
        action: Delete.make({ idField: "route.id" }),
        fields: ["route.id"]
      }),
      rule({
        address: http({ method: "POST", route: "/records/:id/lines" }),
        action: Child.make({ parentField: "route.id" }),
        fields: ["route.id", "body.text"]
      }),
      rule({
        address: http({ method: "POST", route: "/session/refresh" }),
        action: Call.make({ effect: "Write" }),
        fields: []
      })
    ]
  })
}

interface Sent {
  readonly decision: Decision
  readonly reply: O.Option<S.Json>
}

/** A client that asks the guard first and sends only what it passes, as the capture's route handler does. */
const guardedClient = Effect.fnUntraced(function* (origin: string): Effect.fn.Return<
  {
    readonly send: (input: {
      readonly method: HttpMethod.HttpMethod
      readonly path: string
      readonly body: O.Option<S.Json>
    }) => Effect.Effect<Sent, Failure>
    readonly own: (input: { readonly id: string; readonly operation: string }) => Effect.Effect<void>
    readonly judge: (req: GuardRequest) => Effect.Effect<Decision>
    readonly sent: Ref.Ref<ReadonlyArray<Pick<Arrival, "transport" | "method" | "path" | "body">>>
  },
  never,
  HttpClient.HttpClient
> {
  const target = targetFor(origin)
  const list = yield* Ref.make(RecordList.make({ target: target.id, entries: [] }))
  const sent = yield* Ref.make<ReadonlyArray<Pick<Arrival, "transport" | "method" | "path" | "body">>>([])
  const client = yield* HttpClient.HttpClient
  const judge = (req: GuardRequest) =>
    Ref.get(list).pipe(Effect.map((records) => guard({ target, records, req, schema: recordsSchema })))
  const send = Effect.fnUntraced(function* ({
    method,
    path,
    body
  }: {
    readonly method: HttpMethod.HttpMethod
    readonly path: string
    readonly body: O.Option<S.Json>
  }): Effect.fn.Return<Sent, Failure> {
    const text = yield* body.pipe(O.map(JsonValue.FromJson.encodeEffect), Effect.transposeOption)
    const req = GuardRequest.make({
      url: origin + path,
      method,
      headers: O.isSome(text) ? { "content-type": "application/json" } : {},
      ...O.match(text, { onNone: () => ({}), onSome: (value) => ({ body: value }) }),
      socket: false,
      apiRequestsLastMinute: 0
    })
    const decision = yield* judge(req)
    if (!Decision.guards.Pass(decision)) return { decision, reply: O.none() }
    const bare = HttpClientRequest.make(method)(origin + path)
    const request = O.match(text, {
      onNone: () => bare,
      onSome: (value) => HttpClientRequest.bodyText(bare, value, "application/json")
    })
    const response = yield* client.execute(request)
    const answer = yield* response.text
    yield* Ref.update(sent, (all) => [
      ...all,
      { transport: "Http" as const, method, path, body: O.getOrElse(text, () => "") }
    ])
    return { decision, reply: JsonValue.FromJson.decodeOption(answer) }
  })
  const own = ({ id, operation }: { readonly id: string; readonly operation: string }) =>
    Ref.update(list, (records) =>
      RecordList.make(
        Struct.assign(records, {
          entries: [
            ...records.entries,
            RecordList.entry.cases.Confirmed.make({ requestId: operation + "-" + id, operation, id, version: "1" })
          ]
        })
      )
    )
  return { send, own, judge, sent }
})

const passes = <E, R>(sending: Effect.Effect<Sent, E, R>) =>
  sending.pipe(Effect.tap((sent) => Effect.sync(() => assertTrue(Decision.guards.Pass(sent.decision)))))
const refuses = <E, R>(sending: Effect.Effect<Sent, E, R>) =>
  sending.pipe(Effect.tap((sent) => Effect.sync(() => assertTrue(Decision.guards.Refuse(sent.decision)))))
const createdId = (sent: Sent) =>
  sent.reply.pipe(
    O.getOrNull,
    S.decodeUnknownEffect(S.Struct({ id: S.String })),
    Effect.map(({ id }) => id)
  )
const createdNode = (sent: Sent) =>
  sent.reply.pipe(
    O.getOrNull,
    S.decodeUnknownEffect(S.Struct({ data: S.Struct({ createRecord: S.Struct({ id: S.String }) }) })),
    Effect.map(({ data }) => data.createRecord.id)
  )
const logged = (arrivals: ReadonlyArray<Arrival>) =>
  A.map(arrivals, ({ transport, method, path, body }) => ({ transport, method, path, body }))
const query = (document: string): O.Option<S.Json> => O.some({ query: document })
const queryWith = ({
  document,
  variables
}: {
  readonly document: string
  readonly variables: S.Json
}): O.Option<S.Json> => O.some({ query: document, variables })
const services = Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer, Socket.layerWebSocketConstructorGlobal)

layer(services)("the five kinds of rule on the records fixture", (it) => {
  it.effect(
    "GraphQL over HTTP: create, update, delete, child and call reach the server; foreign ids, a filter, an invite and a setting do not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const { origin, arrivals, store } = yield* recordsServer({ introspection: "Open" })
      const { send, own, sent } = yield* guardedClient(origin)
      const post = (body: O.Option<S.Json>) => send({ method: "POST", path: "/graphql", body })

      const create = yield* queryWith({
        document: "mutation ($input: NewRecord!) { createRecord(input: $input) { id } }",
        variables: { input: { name: prefix + "graphql" } }
      }).pipe(post, passes)
      const id = yield* createdNode(create)
      yield* own({ id, operation: "createRecord" })
      const ids = { ids: [id] }
      yield* queryWith({
        document: 'mutation ($ids: [ID!]!) { renameRecords(ids: $ids, name: "' + prefix + 'renamed") { id } }',
        variables: ids
      }).pipe(post, passes)
      yield* query('mutation { addLine(recordId: "' + id + '", text: "first line") { id } }').pipe(post, passes)
      yield* query("mutation { refreshSession }").pipe(post, passes)
      yield* query("{ records { id name lines { text } } }").pipe(post, passes)

      const before = arrivals.length
      yield* query('mutation { renameRecords(ids: ["' + seededId + '"], name: "taken") { id } }').pipe(post, refuses)
      yield* query('mutation { renameRecords(ids: ["' + id + '", "' + seededId + '"], name: "taken") { id } }').pipe(
        post,
        refuses
      )
      yield* query('mutation { deleteRecord(id: "' + seededId + '") }').pipe(post, refuses)
      yield* query('mutation { addLine(recordId: "' + seededId + '", text: "foreign") { id } }').pipe(post, refuses)
      yield* query(
        'mutation { renameRecords(ids: ["' + id + '"], name: "all", where: { name: "Seeded record" }) { id } }'
      ).pipe(post, refuses)
      yield* query('mutation { inviteMember(email: "someone@example.invalid") { id } }').pipe(post, refuses)
      yield* query('mutation { updateSetting(key: "theme", value: "loud") { key } }').pipe(post, refuses)
      yield* query('mutation { createRecord(input: { name: "unmarked" }) { id } }').pipe(post, refuses)
      expect(arrivals.length).toBe(before)

      yield* query('mutation { deleteRecord(id: "' + id + '") }').pipe(post, passes)
      const released = yield* Ref.get(sent)
      expect(logged(arrivals)).toEqual(released)
      expect(O.getOrUndefined(store.get(seededId))).toEqual({
        id: seededId,
        name: "Seeded record",
        version: 1,
        lines: []
      })
      assertNone(store.get(id))
    }),
    { timeout: 15000 }
  )

  it.effect(
    "REST: create, update, delete, child and call reach the server; foreign ids, a filter, an invite and a setting do not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const { origin, arrivals, store } = yield* recordsServer({ introspection: "Open" })
      const { send, own, sent } = yield* guardedClient(origin)

      const create = yield* passes(send({ method: "POST", path: "/records", body: O.some({ name: prefix + "rest" }) }))
      const id = yield* createdId(create)
      yield* own({ id, operation: "POST /records" })
      yield* passes(send({ method: "PATCH", path: "/records/" + id, body: O.some({ name: prefix + "renamed" }) }))
      yield* passes(send({ method: "POST", path: "/records/" + id + "/lines", body: O.some({ text: "first line" }) }))
      yield* passes(send({ method: "POST", path: "/session/refresh", body: O.none() }))
      yield* passes(send({ method: "GET", path: "/records", body: O.none() }))

      const before = arrivals.length
      yield* refuses(send({ method: "PATCH", path: "/records/" + seededId, body: O.some({ name: "taken" }) }))
      yield* refuses(send({ method: "PATCH", path: "/records", body: O.some({ ids: [id, seededId], name: "taken" }) }))
      yield* refuses(send({ method: "DELETE", path: "/records/" + seededId, body: O.none() }))
      yield* refuses(
        send({ method: "POST", path: "/records/" + seededId + "/lines", body: O.some({ text: "foreign" }) })
      )
      yield* refuses(
        send({
          method: "PATCH",
          path: "/records",
          body: O.some({ ids: [id], name: "all", where: { name: "Seeded record" } })
        })
      )
      yield* refuses(send({ method: "POST", path: "/invites", body: O.some({ email: "someone@example.invalid" }) }))
      yield* refuses(send({ method: "PUT", path: "/settings/theme", body: O.some({ value: "loud" }) }))
      yield* refuses(send({ method: "POST", path: "/records", body: O.some({ name: "unmarked" }) }))
      expect(arrivals.length).toBe(before)

      yield* passes(send({ method: "DELETE", path: "/records/" + id, body: O.none() }))
      const released = yield* Ref.get(sent)
      expect(logged(arrivals)).toEqual(released)
      expect(O.getOrUndefined(store.get(seededId))).toEqual({
        id: seededId,
        name: "Seeded record",
        version: 1,
        lines: []
      })
      assertNone(store.get(id))
    }),
    { timeout: 15000 }
  )

  it.effect(
    "GraphQL over a WebSocket: a read reaches the server; a create, an edit, an invite and a setting do not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const { origin, arrivals, store } = yield* recordsServer({ introspection: "Open" })
      const { judge } = yield* guardedClient(origin)
      const url = "ws://" + new URL(origin).host + "/graphql"
      const socket = yield* Socket.makeWebSocket(url)
      const reader = yield* socket.reader
      const writer = yield* socket.writer
      const frames: Array<string> = []
      const subscribe = Effect.fnUntraced(function* ({
        id,
        document
      }: {
        readonly id: string
        readonly document: string
      }): Effect.fn.Return<Decision, Failure> {
        const frame = yield* JsonValue.FromJson.encodeEffect({ id, type: "subscribe", payload: { query: document } })
        const decision = yield* judge(
          GuardRequest.make({ url, method: "GET", headers: {}, body: frame, socket: true, apiRequestsLastMinute: 0 })
        )
        if (!Decision.guards.Pass(decision)) return decision
        frames.push(frame)
        yield* writer.write(frame)
        const answers: Array<string> = []
        while (!A.some(answers, Str.includes('"complete"'))) {
          const batch = yield* reader.pull
          for (const each of batch) answers.push(P.isString(each) ? each : new TextDecoder().decode(each))
        }
        expect(A.some(answers, Str.includes(seededId))).toBe(true)
        return decision
      })

      const opened = yield* subscribe({ id: "1", document: "{ records { id name } }" })
      assertTrue(Decision.guards.Pass(opened))
      const refusals = [
        'mutation { createRecord(input: { name: "' + prefix + 'socket" }) { id } }',
        'mutation { renameRecords(ids: ["' + seededId + '"], name: "taken") { id } }',
        'mutation { inviteMember(email: "someone@example.invalid") { id } }',
        'mutation { updateSetting(key: "theme", value: "loud") { key } }'
      ]
      for (const [index, document] of refusals.entries()) {
        const refused = yield* subscribe({ id: String(index + 2), document })
        assertTrue(Decision.guards.Refuse(refused))
      }

      expect(logged(arrivals)).toEqual(
        A.map(frames, (body) => ({ transport: "Socket", method: "FRAME", path: "/graphql", body }))
      )
      expect(store.all()).toHaveLength(1)
    }),
    { timeout: 15000 }
  )
})
