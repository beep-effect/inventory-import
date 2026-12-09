import { describe, expect, it } from "@effect/vitest"
/**
 * Policy fixtures for the pure guard. Requests are data and never leave this test.
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { buildSchema } from "graphql"

import { JsonValue } from "@beep/schema/Wire"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"

const json = (input: S.Json) => Result.getOrThrow(JsonValue.FromJson.encodeResult(input))

const schema = buildSchema(`
  input Link { owner: ID! }
  input NewItem { name: String!, link: Link }
  type Query { items: [String!]! }
  type Mutation { sendNotice: Boolean!, add(input: NewItem!): ID!, edit(ids: [ID!]!, where: String): Boolean!, remove(id: ID!): Boolean!, child(parent: ID!): Boolean! }
  type Subscription { items: String! }
`)
const target = Target.make({
  id: "fixture",
  hosts: ["fixture.test", "assets.fixture.test", "support.fixture.test"],
  apiHost: "fixture.test",
  graphqlPaths: ["/graphql"],
  denyPaths: ["/settings"],
  prefix: "Fixture1-",
  pace: { requestsPerMinute: 2, actionIntervalMs: 500 },
  folders: { raw: "/capture", records: "/records", lock: "/lock", map: "/map" },
  capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
  components: [],
  secrets: [],
  rules: [
    {
      address: Target.address.cases.Graphql.make({ field: "add" }),
      action: Target.action.cases.Create.make({ nameField: "input.name" }),
      fields: ["input.name", "input.link.owner"],
      idFields: []
    },
    {
      address: Target.address.cases.Graphql.make({ field: "edit" }),
      action: Target.action.cases.Update.make({ idField: "ids" }),
      fields: ["ids"],
      idFields: []
    },
    {
      address: Target.address.cases.Graphql.make({ field: "remove" }),
      action: Target.action.cases.Delete.make({ idField: "id" }),
      fields: ["id"],
      idFields: []
    },
    {
      address: Target.address.cases.Graphql.make({ field: "child" }),
      action: Target.action.cases.Child.make({ parentField: "parent" }),
      fields: ["parent"],
      idFields: []
    },
    {
      address: Target.address.cases.Http.make({ method: "POST", route: "/refresh" }),
      action: Target.action.cases.Call.make({}),
      fields: [],
      idFields: []
    },
    {
      address: Target.address.cases.Http.make({ method: "PATCH", route: "/items/:id" }),
      action: Target.action.cases.Update.make({ idField: "route.id" }),
      fields: ["route.id", "body.link"],
      idFields: ["body.link"]
    }
  ]
})
const journal: RecordList.Encoded = {
  target: "fixture",
  entries: [RecordList.entry.cases.Confirmed.make({ id: "own", version: "1", operation: "add", requestId: "a" })]
}
const records = RecordList.make(journal)
const base = {
  url: "https://fixture.test/graphql",
  method: "POST",
  headers: { "Content-Type": "application/json" },
  socket: false,
  apiRequestsLastMinute: 0
}
const run = ({
  changes,
  policy = target,
  list = records
}: {
  readonly changes: Partial<GuardRequest>
  readonly policy?: Target
  readonly list?: RecordList
}): Decision.Encoded =>
  guard({ target: policy, records: list, req: GuardRequest.make({ ...base, ...changes }), schema })
const document = (query: string) => ({ body: json({ query }) })
const encoded = Result.getOrThrow(Target.encodeResult(target))
// The auth host is also one of the target's hosts, so after sign-in it keeps reads and its one call rule.
const signIn = Target.make(
  Struct.assign(target, {
    hosts: A.append(target.hosts, "auth.fixture.test"),
    capture: {
      ...target.capture,
      recordHosts: ["fixture.test"],
      session: {
        startUrl: "https://fixture.test/",
        landingUrl: "https://fixture.test/home",
        signedInSelector: "main",
        landingSurface: "Fixture home",
        signInHosts: ["auth.fixture.test", "login.fixture.test"]
      }
    },
    rules: [
      ...target.rules,
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/oauth/token", host: "auth.fixture.test" }),
        action: Target.action.cases.Call.make({}),
        fields: [],
        idFields: []
      }
    ]
  })
)
const form = { "content-type": "application/x-www-form-urlencoded" }
const foreignEdit = 'mutation { edit(ids:["other"]) }'

describe("request policy", () => {
  it("denies an unlisted root field behind an alias and operation name", () =>
    expect(Decision.guards.Refuse(run({ changes: document("mutation Read { items: sendNotice }") }))).toBe(true))
  it("judges the operation kind independently of its name", () =>
    expect(Decision.guards.Refuse(run({ changes: document("mutation Query { sendNotice }") }))).toBe(true))
  it("denies two operations in one document", () =>
    expect(Decision.guards.Refuse(run({ changes: document("query A { items } query B { items }") }))).toBe(true))
  it("denies a batch containing a refused member", () =>
    expect(
      Decision.guards.Refuse(run({ changes: { body: json([{ query: "{items}" }, { query: foreignEdit }]) } }))
    ).toBe(true))
  it("denies multipart uploads", () =>
    expect(
      Decision.guards.Refuse(run({ changes: { headers: { "content-type": "multipart/form-data" }, body: "fixture" } }))
    ).toBe(true))
  it("denies a write by GET", () =>
    expect(
      Decision.guards.Refuse(
        run({
          changes: {
            url: "https://fixture.test/graphql?query=" + encodeURIComponent('mutation { remove(id:"own") }'),
            method: "GET"
          }
        })
      )
    ).toBe(true))
  it("denies a foreign edit", () => expect(Decision.guards.Refuse(run({ changes: document(foreignEdit) }))).toBe(true))
  it("denies a foreign delete", () =>
    expect(Decision.guards.Refuse(run({ changes: document('mutation { remove(id:"other") }') }))).toBe(true))
  it("checks every ID in a list", () =>
    expect(Decision.guards.Refuse(run({ changes: document('mutation { edit(ids:["own","other"]) }') }))).toBe(true))
  it("denies filter-based writes", () =>
    expect(Decision.guards.Refuse(run({ changes: document('mutation { edit(ids:["own"],where:"all") }') }))).toBe(true))
  it("denies a foreign parent", () =>
    expect(Decision.guards.Refuse(run({ changes: document('mutation { child(parent:"other") }') }))).toBe(true))
  it("requires the prefix on the configured field", () =>
    expect(
      Decision.guards.Refuse(run({ changes: document('mutation Fixture1 { add(input:{name:"ordinary"}) }') }))
    ).toBe(true))
  it("checks nested IDs by schema type", () =>
    expect(
      Decision.guards.Refuse(
        run({ changes: document('mutation { add(input:{name:"Fixture1-one",link:{owner:"other"}}) }') })
      )
    ).toBe(true))
  it("denies writes with no prefix", () => {
    const { prefix, ...without } = target
    expect(prefix).toBeDefined()
    expect(
      Decision.guards.Refuse(run({ changes: document('mutation { remove(id:"own") }'), policy: Target.make(without) }))
    ).toBe(true)
  })
  it("denies an unspecified POST", () =>
    expect(Decision.guards.Refuse(run({ changes: { url: "https://fixture.test/other" } }))).toBe(true))
  it("matches refresh routes exactly", () =>
    expect(Decision.guards.Refuse(run({ changes: { url: "https://fixture.test/refresh/more" } }))).toBe(true))
  it("passes a query aliased to a mutation name", () =>
    expect(Decision.guards.Pass(run({ changes: document("{ sendNotice: items }") }))).toBe(true))
  it("passes a read by POST under a call rule", () =>
    expect(Decision.guards.Pass(run({ changes: { url: "https://fixture.test/refresh" } }))).toBe(true))
  it("passes a polling read", () =>
    expect(Decision.guards.Pass(run({ changes: { url: "https://fixture.test/items", method: "GET" } }))).toBe(true))
  it("accepts a create using variables and a linked owned ID", () =>
    expect(
      Decision.guards.Pass(
        run({
          changes: {
            body: json({
              query: "mutation ($input: NewItem!) { add(input:$input) }",
              variables: { input: { name: "Fixture1-item", link: { owner: "own" } } }
            })
          }
        })
      )
    ).toBe(true))
  it("accepts listed update, delete and child records", () => {
    for (const query of [
      'mutation { edit(ids:["own"]) }',
      'mutation { remove(id:"own") }',
      'mutation { child(parent:"own") }'
    ])
      expect(Decision.guards.Pass(run({ changes: document(query) }))).toBe(true)
  })
  it("uses route bindings and every declared HTTP body reference", () => {
    const patch = { method: "PATCH", url: "https://fixture.test/items/own" }
    expect(Decision.guards.Pass(run({ changes: { ...patch, body: '{"link":"own"}' } }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: { ...patch, body: '{"link":"other"}' } }))).toBe(true)
  })
  it("preserves reads and stops further business writes while a response is unknown", () => {
    const pending = RecordList.entry.cases.Pending.make({ requestId: "missing", operation: "edit" })
    const unrelated = RecordList.entry.cases.Confirmed.make({
      requestId: "other",
      operation: "edit",
      id: "own",
      version: "2"
    })
    const list = RecordList.make(Struct.assign(records, { entries: [...records.entries, pending, unrelated] }))
    const create = document('mutation { add(input:{name:"Fixture1-next"}) }')
    const patch = { method: "PATCH", url: "https://fixture.test/items/own", body: json({ link: "own" }) }
    expect(Decision.guards.Pass(run({ changes: patch }))).toBe(true)
    expect(Decision.guards.Refuse(run({ list, changes: create }))).toBe(true)
    expect(Decision.guards.Refuse(run({ list, changes: patch }))).toBe(true)
    expect(Decision.guards.Pass(run({ list, changes: document("{items}") }))).toBe(true)
    expect(Decision.guards.Pass(run({ list, changes: { url: "https://fixture.test/refresh" } }))).toBe(true)
  })
  it("resumes writes only after every pending request has a later outcome", () => {
    const first = RecordList.entry.cases.Pending.make({ requestId: "first", operation: "edit" })
    const second = RecordList.entry.cases.Pending.make({ requestId: "second", operation: "remove" })
    const confirmed = RecordList.entry.cases.Confirmed.make({
      requestId: "first",
      operation: "edit",
      id: "own",
      version: "2"
    })
    const removed = RecordList.entry.cases.Removed.make({ requestId: "second", id: "own" })
    const create = document('mutation { add(input:{name:"Fixture1-next"}) }')
    const judge = (entries: RecordList["entries"]) =>
      run({ changes: create, list: RecordList.make(Struct.assign(records, { entries })) })
    expect(Decision.guards.Refuse(judge([first, second, confirmed]))).toBe(true)
    expect(Decision.guards.Pass(judge([first, second, confirmed, removed]))).toBe(true)
    expect(Decision.guards.Refuse(judge([confirmed, first]))).toBe(true)
  })
  it("denies a removed record and a list for another target", () => {
    const remove = document('mutation { remove(id:"own") }')
    expect(
      Decision.guards.Refuse(
        run({ changes: remove, policy: target, list: RecordList.make(Struct.assign(records, { target: "other" })) })
      )
    ).toBe(true)
    expect(
      Decision.guards.Refuse(
        run({
          changes: remove,
          policy: target,
          list: RecordList.make(
            Struct.assign(records, {
              entries: [...records.entries, RecordList.entry.cases.Removed.make({ requestId: "b", id: "own" })]
            })
          )
        })
      )
    ).toBe(true)
  })
  it("holds API requests and agent actions on separate clocks", () => {
    expect(Decision.guards.Hold(run({ changes: { ...document("{items}"), apiRequestsLastMinute: 2 } }))).toBe(true)
    const asset = { url: "https://assets.fixture.test/image", method: "GET", apiRequestsLastMinute: 2 }
    expect(Decision.guards.Pass(run({ changes: asset }))).toBe(true)
    expect(Decision.guards.Hold(run({ changes: { ...asset, elapsedSincePreviousActionMs: 50 } }))).toBe(true)
  })
  it("admits the target's own request headers and refuses routing, override and framing names", () => {
    const accepts = (name: string) =>
      Result.isSuccess(Target.decodeResult({ ...encoded, capture: { ...encoded.capture, requestHeaders: [name] } }))
    for (const name of ["x-reader-time-zone", "apollographql-client-name", "x-client-version"])
      expect(accepts(name)).toBe(true)
    for (const name of [
      "x-forwarded-host",
      "forwarded",
      "x-http-method-override",
      "x-original-url",
      "x-rewrite-url",
      "host",
      "cookie",
      "transfer-encoding",
      "te",
      "via",
      "X-Reader-Time-Zone",
      "x-a\r\nb"
    ])
      expect(accepts(name)).toBe(false)
  })
  it("holds only the named API paths when the API host also serves assets", () => {
    const scoped = Target.make(Struct.assign(target, { apiPaths: ["/graphql"] } as const))
    const script = { url: "https://fixture.test/assets/index.js", method: "GET", apiRequestsLastMinute: 2 }
    expect(Decision.guards.Pass(run({ changes: script, policy: scoped }))).toBe(true)
    expect(Decision.guards.Hold(run({ changes: script }))).toBe(true)
    expect(
      Decision.guards.Hold(run({ changes: { ...document("{items}"), apiRequestsLastMinute: 2 }, policy: scoped }))
    ).toBe(true)
  })
  it("rejects source maps, unlisted hosts, support hosts and denied paths", () => {
    for (const url of [
      "https://fixture.test/app.js.map",
      "https://absent.test/",
      "https://support.fixture.test/",
      "https://fixture.test/settings/a"
    ])
      expect(Decision.guards.Refuse(run({ changes: { url, method: "GET" } }))).toBe(true)
  })
  it("requests a document for a persisted hash", () =>
    expect(
      Decision.guards.PersistedQueryNotFound(
        run({
          changes: {
            body: json({ extensions: { persistedQuery: { version: 1, sha256Hash: Str.repeat("a", 64) } } })
          }
        })
      )
    ).toBe(true))
  it("denies malformed documents", () =>
    expect(Decision.guards.Refuse(run({ changes: document("not a document") }))).toBe(true))
  it("accepts GET queries and all-read batches", () => {
    expect(
      Decision.guards.Pass(run({ changes: { url: "https://fixture.test/graphql?query=%7Bitems%7D", method: "GET" } }))
    ).toBe(true)
    expect(Decision.guards.Pass(run({ changes: { body: '[{"query":"{items}"},{"query":"{items}"}]' } }))).toBe(true)
  })
  it("accepts socket subscriptions and refuses socket writes", () => {
    const socket = (query: string) =>
      run({
        changes: {
          socket: true,
          url: "wss://fixture.test/graphql",
          body: json({ type: "subscribe", payload: { query } })
        }
      })
    expect(Decision.guards.Pass(socket("subscription { items }"))).toBe(true)
    expect(Decision.guards.Refuse(socket('mutation { remove(id:"own") }'))).toBe(true)
  })
  it("passes any sign-in request to a sign-in host only while the person signs in", () => {
    const login = { url: "https://login.fixture.test/session", headers: form, body: "user=a" }
    expect(Decision.guards.Pass(run({ changes: { ...login, signingIn: true }, policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: login, policy: signIn }))).toBe(true)
    const page = { url: "https://login.fixture.test/", method: "GET" }
    expect(Decision.guards.Pass(run({ changes: { ...page, signingIn: true }, policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: page, policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: { ...login, signingIn: true } }))).toBe(true)
  })
  it("keeps a sign-in host that is also a target host to its reads and call rules after sign-in", () => {
    const auth = (route: string) => ({ url: "https://auth.fixture.test" + route, body: "{}" })
    expect(Decision.guards.Pass(run({ changes: auth("/oauth/token"), policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: auth("/oauth/revoke"), policy: signIn }))).toBe(true)
    expect(
      Decision.guards.Pass(run({ changes: { url: "https://auth.fixture.test/me", method: "GET" }, policy: signIn }))
    ).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: { url: "https://fixture.test/oauth/token" }, policy: signIn }))).toBe(
      true
    )
  })
  it("refuses a sign-in host that is recorded and a rule on a host outside the target", () => {
    const signInEncoded = Result.getOrThrow(Target.encodeResult(signIn))
    const decodes = (changes: Partial<Target.Encoded>) =>
      Result.isSuccess(Target.decodeResult({ ...signInEncoded, ...changes }))
    expect(decodes({})).toBe(true)
    expect(
      decodes({ capture: { ...signInEncoded.capture, recordHosts: ["fixture.test", "login.fixture.test"] } })
    ).toBe(false)
    expect(
      decodes({
        rules: [
          {
            address: Target.address.cases.Http.make({ method: "POST", route: "/token", host: "elsewhere.test" }),
            action: Target.action.cases.Call.make({}),
            fields: [],
            idFields: []
          }
        ]
      })
    ).toBe(false)
  })
})
