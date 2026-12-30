/**
 * Policy fixtures for the pure guard. Requests are data and never leave this test.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { buildSchema } from "graphql"

import { JsonValue } from "@beep/schema/Wire"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard, offTargetReason, signInHostHeld } from "../src/RequestGuard.rules.ts"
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
      action: Target.action.cases.Call.make({ effect: "Write" }),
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
  headers: R.singleton("Content-Type", "application/json"),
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
        signInHosts: ["auth.fixture.test", "login.fixture.test"],
        identityHosts: ["accounts.idp.test"]
      }
    },
    rules: [
      ...target.rules,
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/oauth/token", host: "auth.fixture.test" }),
        action: Target.action.cases.Call.make({ effect: "Write" }),
        fields: [],
        idFields: []
      },
      // The sign-in post on a sign-in host that is not one of the target's hosts.
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/session", host: "login.fixture.test" }),
        action: Target.action.cases.Call.make({ effect: "SignIn" }),
        fields: ["body.user", "query.v"],
        idFields: []
      }
    ]
  })
)
// A call rule listing an empty array, an empty object and a selector-like key, and a create rule on the same route
// shape, for the empty-field and line-stream cases.
const calls = Target.make(
  Struct.assign(target, {
    rules: [
      ...target.rules,
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/notes" }),
        action: Target.action.cases.Call.make({ effect: "Write" }),
        fields: ["body.notes", "body.madeOn", "body.where", "query.v"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/rpc" }),
        action: Target.action.cases.Call.make({ effect: "Write" }),
        fields: ["body.tag", "body.id"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/items" }),
        action: Target.action.cases.Create.make({ nameField: "body.name" }),
        fields: ["body.name"],
        idFields: []
      }
    ]
  })
)
const reasonOf = (decision: Decision.Encoded): string => (Decision.guards.Refuse(decision) ? decision.reason : "Pass")
const post = ({
  route,
  body,
  type = "application/json"
}: {
  readonly route: string
  readonly body: string
  readonly type?: string
}) => ({
  changes: { url: "https://fixture.test" + route, headers: R.singleton("content-type", type), body },
  policy: calls
})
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
      Decision.guards.Refuse(
        run({ changes: { headers: R.singleton("content-type", "multipart/form-data"), body: "fixture" } })
      )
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
  it("passes a browser's bodiless preflight to the GraphQL endpoint and refuses an OPTIONS that carries a body", () => {
    expect(Decision.guards.Pass(run({ changes: { method: "OPTIONS", headers: {} } }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: { method: "OPTIONS", body: json({ query: "{items}" }) } }))).toBe(true)
  })
  it("passes a client's name and version beside a query, and names any other extension it refuses", () => {
    const clientLibrary = { name: "a-client", version: "4.0.0" }
    expect(
      Decision.guards.Pass(run({ changes: { body: json({ query: "{items}", extensions: { clientLibrary } }) } }))
    ).toBe(true)
    expect(reasonOf(run({ changes: { body: json({ query: "{items}", extensions: { tracing: true } }) } }))).toBe(
      "A GraphQL request's envelope has a field or value the guard does not read: extensions.tracing"
    )
    expect(reasonOf(run({ changes: { body: json({ extensions: { clientLibrary } }) } }))).toBe(
      "A GraphQL request carries no query"
    )
  })
  it("passes a read on its shape when the saved schema lacks its fields, and checks a write in full", () => {
    const read = run({ changes: document("{ items notInTheSchema }") })
    expect(Decision.guards.Pass(read) && read.unchecked).toEqual([
      'Cannot query field "notInTheSchema" on type "Query".'
    ])
    const plain = run({ changes: document("{items}") })
    expect(Decision.guards.Pass(plain) && plain.unchecked).toBe(undefined)
    expect(reasonOf(run({ changes: document("mutation { notInTheSchema }") }))).toBe(
      "A GraphQL query does not validate against the saved schema"
    )
    expect(reasonOf(run({ changes: document("{ __schema { types { name } } }") }))).toBe(
      "A GraphQL query asks for introspection or an unsupported directive"
    )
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
  it("passes only reads and the target's sign-in calls to a sign-in host, and only while the person signs in", () => {
    const login = { url: "https://login.fixture.test/session", body: json({ user: "a" }) }
    expect(Decision.guards.Pass(run({ changes: { ...login, signingIn: true }, policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: login, policy: signIn }))).toBe(true)
    const page = { url: "https://login.fixture.test/", method: "GET" }
    expect(Decision.guards.Pass(run({ changes: { ...page, signingIn: true }, policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: page, policy: signIn }))).toBe(true)
    expect(Decision.guards.Refuse(run({ changes: { ...login, signingIn: true } }))).toBe(true)
  })
  // The "Reads and SignIn rules only" choice: every other method to a sign-in host is held, listed or not.
  it("holds an unlisted post, a listed write call and another method to a sign-in host while the person signs in", () => {
    const signingIn = (changes: Partial<GuardRequest>) =>
      reasonOf(run({ changes: { ...changes, signingIn: true, writesHeld: true }, policy: signIn }))
    expect(signingIn({ url: "https://auth.fixture.test/oauth/revoke", body: "{}" })).toBe(signInHostHeld)
    expect(signingIn({ url: "https://login.fixture.test/elsewhere", body: "{}" })).toBe(signInHostHeld)
    // The token call is listed, as a write: held until recording, not sent while the person signs in.
    expect(signingIn({ url: "https://auth.fixture.test/oauth/token", body: "{}" })).toBe(signInHostHeld)
    expect(signingIn({ url: "https://login.fixture.test/session", method: "PUT", body: json({ user: "a" }) })).toBe(
      signInHostHeld
    )
    expect(signingIn({ url: "https://login.fixture.test/session", body: json({ user: "a", other: "b" }) })).toBe(
      "Unlisted argument or selector"
    )
    expect(signingIn({ url: "https://login.fixture.test/session", body: json({ user: "a" }) })).toBe("Pass")
  })
  // A sign-in client that posts a form, with its version in the query: read like JSON, each key judged by the fields.
  it("passes a sign-in call sent as a form with listed query keys, and refuses any key the rule does not list", () => {
    const signingIn = (changes: Partial<GuardRequest>) =>
      reasonOf(run({ changes: { headers: form, ...changes, signingIn: true, writesHeld: true }, policy: signIn }))
    expect(signingIn({ url: "https://login.fixture.test/session?v=2", body: "user=a" })).toBe("Pass")
    expect(signingIn({ url: "https://login.fixture.test/session", body: "user=a&other=b" })).toBe(
      "Unlisted argument or selector"
    )
    expect(signingIn({ url: "https://login.fixture.test/session?w=2", body: "user=a" })).toBe(
      "Unlisted argument or selector"
    )
    expect(signingIn({ url: "https://login.fixture.test/session", body: "user=a&user=b" })).toBe("Invalid HTTP body")
    expect(signingIn({ url: "https://login.fixture.test/session?v=1&v=2", body: "user=a" })).toBe("Invalid HTTP query")
    expect(signingIn({ url: "https://login.fixture.test/session?_method=DELETE", body: "user=a" })).toBe(
      "Request override"
    )
    expect(signingIn({ url: "https://login.fixture.test/elsewhere", body: "user=a" })).toBe(signInHostHeld)
  })
  // An outside identity provider's pages, while the person signs in: anything but a socket passes, and nothing after.
  it("sends an identity host any request while the person signs in, and refuses it after landing", () => {
    const idp = {
      url: "https://accounts.idp.test/v3/signin/challenge?hl=en",
      headers: { "content-type": "application/x-www-form-urlencoded;charset=utf-8", "x-same-domain": "1" },
      body: "f.req=%5B%5D&continue=x&continue=y"
    }
    expect(reasonOf(run({ changes: { ...idp, signingIn: true, writesHeld: true }, policy: signIn }))).toBe("Pass")
    expect(
      reasonOf(run({ changes: { url: "https://accounts.idp.test/", method: "GET", signingIn: true }, policy: signIn }))
    ).toBe("Pass")
    expect(
      reasonOf(run({ changes: { url: "wss://accounts.idp.test/live", socket: true, signingIn: true }, policy: signIn }))
    ).toBe(offTargetReason)
    expect(reasonOf(run({ changes: idp, policy: signIn }))).toBe(offTargetReason)
    expect(reasonOf(run({ changes: { url: "https://accounts.idp.test/", method: "GET" }, policy: signIn }))).toBe(
      offTargetReason
    )
    // Another host is no identity host for being near one.
    expect(
      reasonOf(run({ changes: { ...idp, url: "https://idp.test/signin", signingIn: true }, policy: signIn }))
    ).toBe(offTargetReason)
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
            action: Target.action.cases.Call.make({ effect: "Write" }),
            fields: [],
            idFields: []
          }
        ]
      })
    ).toBe(false)
    // An identity host is never one of the target's own hosts, a record host or a sign-in host.
    const withIdentity = (host: string) =>
      decodes({
        capture: {
          ...signInEncoded.capture,
          session: {
            startUrl: "https://fixture.test/",
            landingUrl: "https://fixture.test/home",
            signedInSelector: "main",
            landingSurface: "Fixture home",
            signInHosts: ["auth.fixture.test", "login.fixture.test"],
            identityHosts: [host]
          }
        }
      })
    expect(withIdentity("accounts.idp.test")).toBe(true)
    expect(withIdentity("fixture.test")).toBe(false)
    expect(withIdentity("auth.fixture.test")).toBe(false)
    expect(withIdentity("login.fixture.test")).toBe(false)
    // A quiet host is never one of the target's own hosts, a record host, a sign-in host or an identity host.
    const withQuiet = (host: string) =>
      decodes({
        capture: {
          ...signInEncoded.capture,
          quietHosts: [host],
          session: {
            startUrl: "https://fixture.test/",
            landingUrl: "https://fixture.test/home",
            signedInSelector: "main",
            landingSurface: "Fixture home",
            signInHosts: ["auth.fixture.test", "login.fixture.test"],
            identityHosts: ["accounts.idp.test"]
          }
        }
      })
    expect(withQuiet("errors.tracker.test")).toBe(true)
    expect(withQuiet("fixture.test")).toBe(false)
    expect(withQuiet("auth.fixture.test")).toBe(false)
    expect(withQuiet("login.fixture.test")).toBe(false)
    expect(withQuiet("accounts.idp.test")).toBe(false)
    // A sign-in host that is not a target host carries sign-in calls only.
    expect(
      decodes({
        rules: [
          {
            address: Target.address.cases.Http.make({ method: "POST", route: "/token", host: "login.fixture.test" }),
            action: Target.action.cases.Call.make({ effect: "Write" }),
            fields: [],
            idFields: []
          }
        ]
      })
    ).toBe(false)
  })
  it("passes an empty array or object only at a field the rule lists, never at a selector-like key", () => {
    expect(Decision.guards.Pass(run(post({ route: "/notes", body: '{"notes":[],"madeOn":{}}' })))).toBe(true)
    expect(reasonOf(run(post({ route: "/notes", body: '{"notes":[],"other":[]}' })))).toBe(
      "Unlisted argument or selector"
    )
    expect(reasonOf(run(post({ route: "/notes", body: '{"madeOn":{},"other":{}}' })))).toBe(
      "Unlisted argument or selector"
    )
    // Listed or not, a selector-like key is refused, empty or full.
    expect(reasonOf(run(post({ route: "/notes", body: '{"notes":[],"where":{}}' })))).toBe(
      "Unlisted argument or selector"
    )
    expect(reasonOf(run(post({ route: "/notes", body: '{"where":[]}' })))).toBe("Unlisted argument or selector")
    // A listed empty object holds no unlisted member.
    expect(reasonOf(run(post({ route: "/notes", body: '{"madeOn":{"x":1}}' })))).toBe("Unlisted argument or selector")
  })
  it("reads a form body like a JSON one and judges each query key by the rule's fields", () => {
    expect(reasonOf(run(post({ route: "/notes", body: "notes=a", type: form["content-type"] })))).toBe("Pass")
    expect(reasonOf(run(post({ route: "/notes?v=2", body: '{"notes":"a"}' })))).toBe("Pass")
    expect(reasonOf(run(post({ route: "/notes", body: "notes=a&other=b", type: form["content-type"] })))).toBe(
      "Unlisted argument or selector"
    )
    expect(reasonOf(run(post({ route: "/notes", body: "where=all", type: form["content-type"] })))).toBe(
      "Unlisted argument or selector"
    )
    expect(reasonOf(run(post({ route: "/notes?w=2", body: '{"notes":"a"}' })))).toBe("Unlisted argument or selector")
    expect(reasonOf(run(post({ route: "/notes?v=1&v=2", body: '{"notes":"a"}' })))).toBe("Invalid HTTP query")
    expect(reasonOf(run(post({ route: "/notes", body: "notes=a&notes=b", type: form["content-type"] })))).toBe(
      "Invalid HTTP body"
    )
    expect(reasonOf(run(post({ route: "/notes?_method=PUT", body: '{"notes":"a"}' })))).toBe("Request override")
    expect(reasonOf(run(post({ route: "/notes", body: "notes=a", type: "text/plain" })))).toBe("Unsupported HTTP write")
    // A create still needs its prefix, sent as a form or not.
    expect(reasonOf(run(post({ route: "/items", body: "name=other", type: form["content-type"] })))).not.toBe("Pass")
  })
  it("passes a stream of JSON lines only under a call rule naming its route, each line judged", () => {
    const ndjson = "application/x-ndjson"
    expect(
      Decision.guards.Pass(run(post({ route: "/rpc", body: '{"tag":"A","id":0}\n{"tag":"B","id":1}\n', type: ndjson })))
    ).toBe(true)
    expect(
      reasonOf(run(post({ route: "/rpc", body: '{"tag":"A","id":0}\n{"tag":"B","where":"all"}\n', type: ndjson })))
    ).toBe("Unlisted argument or selector")
    expect(reasonOf(run(post({ route: "/rpc", body: '{"tag":"A"}\nnot json\n', type: ndjson })))).toBe(
      "Invalid HTTP body"
    )
    expect(reasonOf(run(post({ route: "/rpc", body: "\n", type: ndjson })))).toBe("Invalid HTTP body")
    expect(reasonOf(run(post({ route: "/items", body: '{"name":"Fixture1-a"}\n', type: ndjson })))).toBe(
      "Unsupported HTTP write"
    )
    expect(reasonOf(run(post({ route: "/unlisted", body: '{"tag":"A"}\n', type: ndjson })))).toBe(
      "Unlisted HTTP request"
    )
  })
})

// The own app's calls as the preview target names them: what each one does on the server, not its route, decides
// whether a browser that is not recording may send it.
const ownApp = Target.make(
  Struct.assign(target, {
    rules: [
      ...target.rules,
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/api/auth/sign-in/email" }),
        action: Target.action.cases.Call.make({ effect: "SignIn" }),
        fields: ["body.email", "body.password"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/api/model/catalog/member/" }),
        action: Target.action.cases.Call.make({ effect: "Read" }),
        fields: ["body._tag", "body.id", "body.tag", "body.payload.input.importId"],
        idFields: []
      },
      {
        address: Target.address.cases.Http.make({ method: "POST", route: "/api/v1/imports/uploads" }),
        action: Target.action.cases.Call.make({ effect: "Write" }),
        fields: ["body.key", "body.chunkCount"],
        idFields: []
      }
    ]
  })
)
const held = (changes: Partial<GuardRequest>) =>
  reasonOf(run({ policy: ownApp, list: RecordList.make({ target: ownApp.id, entries: [] }), changes }))
// Frames of the model's RPC transport, written as the JSON text the page sends.
const memberRead = '{"_tag":"Request","id":"1","tag":"ImportStatus.get","payload":{"input":{"importId":"i"}}}'

describe("a browser that is not recording", () => {
  it("sends a read call, and a sign-in call only while the person signs in", () => {
    expect(held({ ...post({ route: "/api/model/catalog/member/", body: memberRead }).changes, writesHeld: true })).toBe(
      "Pass"
    )
    const signIn = post({ route: "/api/auth/sign-in/email", body: json({ email: "a@b.test", password: "x" }) }).changes
    expect(held({ ...signIn, writesHeld: true, signingIn: true })).toBe("Pass")
    expect(held({ ...signIn, writesHeld: true })).toBe("A listed write is held until recording")
  })
  it("holds a write call, and every create, update, delete and child", () => {
    const upload = post({ route: "/api/v1/imports/uploads", body: json({ key: "k", chunkCount: 1 }) }).changes
    expect(held({ ...upload, writesHeld: true, signingIn: true })).toBe("A listed write is held until recording")
    expect(held({ ...upload })).toBe("Pass")
    expect(held({ ...post({ route: "/refresh", body: "{}" }).changes, writesHeld: true })).toBe(
      "A listed write is held until recording"
    )
    expect(held({ ...document('mutation { add(input: { name: "Fixture1-a" }) }'), writesHeld: true })).toBe(
      "A listed write is held until recording"
    )
  })
  it("still sends a plain read and a GraphQL query", () => {
    expect(held({ url: "https://fixture.test/items", method: "GET", writesHeld: true })).toBe("Pass")
    expect(held({ ...document("{ items }"), writesHeld: true })).toBe("Pass")
  })
})

// The member route carries the Api's queries and its commands alike, told apart by `tag`. Each shipped own-app target
// lists the queries only, so a command whose other fields are all listed is still refused, before recording or during.
// A frame of the model's RPC transport as the JSON text the page sends, one a line.
const memberLine = (frame: string): string => frame + "\n"
const ownTargets = ["inventory-preview.json", "inventory-dev-import.json"]
layer(NodeServices.layer)("a read rule that lists the operations it allows", (it) => {
  const member = Effect.fnUntraced(function* (
    file: string
  ): Effect.fn.Return<
    (body: string, changes: Partial<GuardRequest>) => string,
    PlatformError.PlatformError | S.SchemaError,
    FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const text = yield* fs.readFileString(paths.join(import.meta.dirname, "..", "targets", file))
    const policy = yield* S.decodeEffect(S.fromJsonString(Target))(text)
    return (body: string, changes: Partial<GuardRequest>) =>
      reasonOf(
        guard({
          target: policy,
          records: RecordList.make({ target: policy.id, entries: [] }),
          req: GuardRequest.make({
            ...base,
            url: "http://" + policy.hosts[0] + "/api/model/catalog/member/",
            headers: R.singleton("content-type", "application/x-ndjson"),
            body,
            ...changes
          })
        })
      )
  })
  const signInBrowser = { writesHeld: true, signingIn: true }
  const recording = {}
  it.effect("passes a query tag, from the sign-in browser and while recording", () =>
    Effect.forEach(
      ownTargets,
      (file) =>
        Effect.map(member(file), (send) => {
          const query = memberLine(
            '{"_tag":"Request","id":0,"tag":"ImportReview","payload":{"input":{"importId":"i"},"atLeast":[]},"headers":[]}'
          )
          expect([file, send(query, signInBrowser), send(query, recording)]).toEqual([file, "Pass", "Pass"])
        }),
      { concurrency: 1 }
    )
  )
  it.effect(
    "passes a page of a review's stored items and one of a result's rows, with a cursor, a size and signed receipts",
    () =>
      Effect.forEach(
        ownTargets,
        (file) =>
          Effect.map(member(file), (send) => {
            const page = memberLine(
              '{"_tag":"Request","id":4,"tag":"ImportReviewItems","payload":{"input":{"importId":"i"},"atLeast":[{"stream":"s","version":2,"sig":"signed"}],"after":"NUT-0008"},"headers":[]}'
            )
            const rows = memberLine(
              '{"_tag":"Request","id":5,"tag":"ImportOutcomes","payload":{"input":{"importId":"i"},"atLeast":[],"take":100},"headers":[]}'
            )
            const sent = A.flatMap([page, rows], (line) => [send(line, signInBrowser), send(line, recording)])
            expect([file, ...sent]).toEqual([file, "Pass", "Pass", "Pass", "Pass"])
          }),
        { concurrency: 1 }
      )
  )
  it.effect("refuses a command tag sent with only listed fields, naming the path and the value", () =>
    Effect.forEach(
      ownTargets,
      (file) =>
        Effect.map(member(file), (send) => {
          const command = memberLine(
            '{"_tag":"Request","id":1,"tag":"ReopenImport","payload":{"input":{"importId":"i"}},"headers":[]}'
          )
          const reason = 'The value "ReopenImport" at body.tag, which the rule does not allow'
          expect([file, send(command, signInBrowser), send(command, recording)]).toEqual([file, reason, reason])
        }),
      { concurrency: 1 }
    )
  )
  it.effect("refuses a line with no tag, and one whose tag is not a name", () =>
    Effect.forEach(
      ownTargets,
      (file) =>
        Effect.map(member(file), (send) => {
          const untagged = memberLine('{"_tag":"Request","id":2,"payload":{"input":{"importId":"i"}},"headers":[]}')
          const listed = memberLine('{"_tag":"Request","id":3,"tag":["ImportReview"],"headers":[]}')
          expect([file, send(untagged, recording), send(listed, signInBrowser)]).toEqual([
            file,
            "No value at body.tag, which must name an allowed operation",
            'The value ["ImportReview"] at body.tag, which the rule does not allow'
          ])
        }),
      { concurrency: 1 }
    )
  )
  it("decodes no rule whose discriminator is missing its path or is not one of its fields", () => {
    const [rule] = encoded.rules
    const decode = (discriminator: unknown) =>
      Result.isSuccess(
        S.decodeUnknownResult(Target)({ ...encoded, rules: [{ ...rule, discriminator }, ...A.drop(encoded.rules, 1)] })
      )
    expect([
      decode({ path: "input.name", values: ["A"] }),
      decode({ values: ["A"] }),
      decode({ path: "input.elsewhere", values: ["A"] }),
      decode({ path: "input.name", values: [] })
    ]).toEqual([true, false, false, false])
  })
})
