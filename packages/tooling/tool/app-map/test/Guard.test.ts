/**
 * Policy fixtures for the pure guard. Requests are data and never leave this test.
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { buildSchema } from "graphql"

import { guard } from "../src/Guard.behavior.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { Target, RecordList } from "../src/Target.schema.ts"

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
      address: { _tag: "Graphql", field: "add" },
      action: { _tag: "Create", nameField: "input.name" },
      fields: ["input.name", "input.link.owner"],
      idFields: []
    },
    {
      address: { _tag: "Graphql", field: "edit" },
      action: { _tag: "Update", idField: "ids" },
      fields: ["ids"],
      idFields: []
    },
    {
      address: { _tag: "Graphql", field: "remove" },
      action: { _tag: "Delete", idField: "id" },
      fields: ["id"],
      idFields: []
    },
    {
      address: { _tag: "Graphql", field: "child" },
      action: { _tag: "Child", parentField: "parent" },
      fields: ["parent"],
      idFields: []
    },
    {
      address: { _tag: "Http", method: "POST", route: "/refresh" },
      action: { _tag: "Call" },
      fields: [],
      idFields: []
    },
    {
      address: { _tag: "Http", method: "PATCH", route: "/items/:id" },
      action: { _tag: "Update", idField: "route.id" },
      fields: ["route.id", "body.link"],
      idFields: ["body.link"]
    }
  ]
})
const records = RecordList.make({
  target: "fixture",
  entries: [{ _tag: "Confirmed", id: "own", version: "1", operation: "add", requestId: "a" }]
})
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
}) => guard({ target: policy, records: list, req: GuardRequest.make({ ...base, ...changes }), schema })._tag
const document = (query: string) => ({ body: JSON.stringify({ query }) })
const foreignEdit = 'mutation { edit(ids:["other"]) }'

describe("request policy", () => {
  it("denies an unlisted root field behind an alias and operation name", () =>
    expect(run({ changes: document("mutation Read { items: sendNotice }") })).toBe("Refuse"))
  it("judges the operation kind independently of its name", () =>
    expect(run({ changes: document("mutation Query { sendNotice }") })).toBe("Refuse"))
  it("denies two operations in one document", () =>
    expect(run({ changes: document("query A { items } query B { items }") })).toBe("Refuse"))
  it("denies a batch containing a refused member", () =>
    expect(run({ changes: { body: JSON.stringify([{ query: "{items}" }, { query: foreignEdit }]) } })).toBe("Refuse"))
  it("denies multipart uploads", () =>
    expect(run({ changes: { headers: { "content-type": "multipart/form-data" }, body: "fixture" } })).toBe("Refuse"))
  it("denies a write by GET", () =>
    expect(
      run({
        changes: {
          url: "https://fixture.test/graphql?query=" + encodeURIComponent('mutation { remove(id:"own") }'),
          method: "GET"
        }
      })
    ).toBe("Refuse"))
  it("denies a foreign edit", () => expect(run({ changes: document(foreignEdit) })).toBe("Refuse"))
  it("denies a foreign delete", () =>
    expect(run({ changes: document('mutation { remove(id:"other") }') })).toBe("Refuse"))
  it("checks every ID in a list", () =>
    expect(run({ changes: document('mutation { edit(ids:["own","other"]) }') })).toBe("Refuse"))
  it("denies filter-based writes", () =>
    expect(run({ changes: document('mutation { edit(ids:["own"],where:"all") }') })).toBe("Refuse"))
  it("denies a foreign parent", () =>
    expect(run({ changes: document('mutation { child(parent:"other") }') })).toBe("Refuse"))
  it("requires the prefix on the configured field", () =>
    expect(run({ changes: document('mutation Fixture1 { add(input:{name:"ordinary"}) }') })).toBe("Refuse"))
  it("checks nested IDs by schema type", () =>
    expect(run({ changes: document('mutation { add(input:{name:"Fixture1-one",link:{owner:"other"}}) }') })).toBe(
      "Refuse"
    ))
  it("denies writes with no prefix", () => {
    const { prefix, ...without } = target
    expect(prefix).toBeDefined()
    expect(run({ changes: document('mutation { remove(id:"own") }'), policy: Target.make(without) })).toBe("Refuse")
  })
  it("denies an unspecified POST", () => expect(run({ changes: { url: "https://fixture.test/other" } })).toBe("Refuse"))
  it("matches refresh routes exactly", () =>
    expect(run({ changes: { url: "https://fixture.test/refresh/more" } })).toBe("Refuse"))
  it("passes a query aliased to a mutation name", () =>
    expect(run({ changes: document("{ sendNotice: items }") })).toBe("Pass"))
  it("passes a read by POST under a call rule", () =>
    expect(run({ changes: { url: "https://fixture.test/refresh" } })).toBe("Pass"))
  it("passes a polling read", () =>
    expect(run({ changes: { url: "https://fixture.test/items", method: "GET" } })).toBe("Pass"))
  it("accepts a create using variables and a linked owned ID", () =>
    expect(
      run({
        changes: {
          body: JSON.stringify({
            query: "mutation ($input: NewItem!) { add(input:$input) }",
            variables: { input: { name: "Fixture1-item", link: { owner: "own" } } }
          })
        }
      })
    ).toBe("Pass"))
  it("accepts listed update, delete and child records", () => {
    for (const query of [
      'mutation { edit(ids:["own"]) }',
      'mutation { remove(id:"own") }',
      'mutation { child(parent:"own") }'
    ])
      expect(run({ changes: document(query) })).toBe("Pass")
  })
  it("uses route bindings and every declared HTTP body reference", () => {
    const patch = { method: "PATCH", url: "https://fixture.test/items/own" }
    expect(run({ changes: { ...patch, body: '{"link":"own"}' } })).toBe("Pass")
    expect(run({ changes: { ...patch, body: '{"link":"other"}' } })).toBe("Refuse")
  })
  it("denies a removed record and a list for another target", () => {
    const remove = document('mutation { remove(id:"own") }')
    expect(run({ changes: remove, policy: target, list: RecordList.make({ ...records, target: "other" }) })).toBe(
      "Refuse"
    )
    expect(
      run({
        changes: remove,
        policy: target,
        list: RecordList.make({
          ...records,
          entries: [...records.entries, { _tag: "Removed", requestId: "b", id: "own" }]
        })
      })
    ).toBe("Refuse")
  })
  it("holds API requests and agent actions on separate clocks", () => {
    expect(run({ changes: { ...document("{items}"), apiRequestsLastMinute: 2 } })).toBe("Hold")
    const asset = { url: "https://assets.fixture.test/image", method: "GET", apiRequestsLastMinute: 2 }
    expect(run({ changes: asset })).toBe("Pass")
    expect(run({ changes: { ...asset, elapsedSincePreviousActionMs: 50 } })).toBe("Hold")
  })
  it("rejects source maps, unlisted hosts, support hosts and denied paths", () => {
    for (const url of [
      "https://fixture.test/app.js.map",
      "https://absent.test/",
      "https://support.fixture.test/",
      "https://fixture.test/settings/a"
    ])
      expect(run({ changes: { url, method: "GET" } })).toBe("Refuse")
  })
  it("requests a document for a persisted hash", () =>
    expect(
      run({
        changes: {
          body: JSON.stringify({ extensions: { persistedQuery: { version: 1, sha256Hash: "a".repeat(64) } } })
        }
      })
    ).toBe("PersistedQueryNotFound"))
  it("denies malformed documents", () => expect(run({ changes: document("not a document") })).toBe("Refuse"))
  it("accepts GET queries and all-read batches", () => {
    expect(run({ changes: { url: "https://fixture.test/graphql?query=%7Bitems%7D", method: "GET" } })).toBe("Pass")
    expect(run({ changes: { body: '[{"query":"{items}"},{"query":"{items}"}]' } })).toBe("Pass")
  })
  it("accepts socket subscriptions and refuses socket writes", () => {
    const socket = (query: string) =>
      run({
        changes: {
          socket: true,
          url: "wss://fixture.test/graphql",
          body: JSON.stringify({ type: "subscribe", payload: { query } })
        }
      })
    expect(socket("subscription { items }")).toBe("Pass")
    expect(socket('mutation { remove(id:"own") }')).toBe("Refuse")
  })
})
