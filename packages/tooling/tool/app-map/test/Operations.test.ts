/**
 * `map operations` on a capture written in the test: grouping by document hash and name, documents and fragments
 * taken from a saved bundle, typing against the kept schema, rejected operations and unused root fields.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"
import * as G from "graphql"

import { JsonValue } from "@beep/schema/Wire"

import { clientSchema } from "../src/Introspection.rules.ts"
import { bundleDocuments, operationsReport } from "../src/Operations.rules.ts"
import { Target } from "../src/Target.schema.ts"
import { recordsSchema } from "./fixtures/Records.fixture.ts"

const host = "app.fixture.test"
const endpoint = "https://" + host + "/graphql"
const records = "query Records { records { id ...RecordFields } }"
const settings = "query Settings { settings { key value } }"
const unknownHash = Str.repeat(64)("f")
const digest = (text: string) => bytesToHex(sha256(utf8ToBytes(text)))
const bundle = A.join(
  [
    'const fields = "fragment RecordFields on Record {\\n  name\\n  version\\n}";',
    "const settings = `" + settings + "`;",
    "const unused = 'mutation Unused($id: ID!) { deleteRecord(id: $id) }';",
    'const words = "not a query at all";'
  ],
  "\n"
)

const json = (input: S.Json) => Result.getOrThrow(JsonValue.FromJson.encodeResult(input))
const post = (body: S.Json) => ({
  request: { method: "POST", url: endpoint, postData: { mimeType: "application/json", text: json(body) } }
})
const har = {
  log: {
    entries: [
      post({ query: records, operationName: "Records" }),
      post({ query: records, operationName: "Records" }),
      post([
        {
          query: "mutation CreateRecord($input: NewRecord!) { createRecord(input: $input) { id } }",
          variables: { input: { name: "Fixture1-one" } }
        },
        { operationName: "Settings", extensions: { persistedQuery: { version: 1, sha256Hash: digest(settings) } } }
      ]),
      { request: { method: "GET", url: endpoint + "?query=" + encodeURIComponent('{ record(id: "x") { id } }') } },
      post({ query: "query Broken { records { missingField } }" }),
      post({ extensions: { persistedQuery: { version: 1, sha256Hash: unknownHash } } }),
      { request: { method: "POST", url: "https://" + host + "/records", postData: { text: '{"query":"{ x }"}' } } },
      { request: { method: "POST", url: "https://elsewhere.fixture.test/graphql", postData: { text: "{}" } } }
    ]
  }
}

const target = Target.make({
  id: "records-fixture",
  hosts: [host],
  apiHost: host,
  graphqlPaths: ["/graphql"],
  denyPaths: [],
  rules: [],
  pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
  capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
  components: [],
  secrets: [],
  folders: { raw: "/unused/raw", lock: "/unused/lock", map: "/unused/map" }
})

const kept = Result.getOrThrow(clientSchema(G.introspectionFromSchema(recordsSchema)))
const report = operationsReport({
  target,
  schemaDate: "2026-12-05T00:00:00.000Z",
  schema: kept,
  har,
  bundles: [bundle]
})
const named = (name: string) => A.findFirst(report.operations, (operation) => O.contains(operation.name, name))

describe("map operations", () => {
  it("reads the GraphQL documents written in a bundle and nothing else", () =>
    expect(bundleDocuments(bundle)).toEqual([
      "fragment RecordFields on Record {\n  name\n  version\n}",
      settings,
      "mutation Unused($id: ID!) { deleteRecord(id: $id) }"
    ]))

  it("groups repeated requests by hash and name and types them with a fragment from the bundle", () =>
    expect(O.getOrUndefined(named("Records"))).toEqual({
      hash: digest(records),
      name: O.some("Records"),
      kind: "Query",
      roots: [{ field: "records", type: "[Record!]!" }],
      variables: [],
      sources: ["Capture"],
      seen: 2
    }))

  it("types a batch member's variables and roots", () =>
    expect(O.getOrUndefined(named("CreateRecord"))).toMatchObject({
      kind: "Mutation",
      roots: [{ field: "createRecord", type: "Record!" }],
      variables: [{ name: "input", type: "NewRecord!" }],
      seen: 1
    }))

  it("finds a persisted query's document in the bundle by its hash", () =>
    expect(O.getOrUndefined(named("Settings"))).toMatchObject({
      hash: digest(settings),
      sources: ["Capture", "Bundle"],
      seen: 1
    }))

  it("keeps an anonymous GET query and a bundle-only operation", () => {
    expect(
      A.some(report.operations, (operation) => O.isNone(operation.name) && operation.roots[0]?.field === "record")
    ).toBe(true)
    expect(O.getOrUndefined(named("Unused"))).toMatchObject({ sources: ["Bundle"], seen: 0, kind: "Mutation" })
  })

  it("lists the operations the schema rejects and the hashes with no document", () => {
    expect(
      A.sort(
        A.map(report.rejected, (rejected) => rejected.hash),
        Order.String
      )
    ).toEqual(A.sort([digest("query Broken { records { missingField } }"), unknownHash], Order.String))
    const broken = A.findFirst(report.rejected, (rejected) => rejected.hash !== unknownHash)
    expect(O.getOrUndefined(broken)?.reasons[0]).toContain("missingField")
  })

  it("ignores requests to other paths and hosts", () =>
    expect(A.reduce(report.operations, 0, (sum, operation) => sum + operation.seen)).toBe(5))

  it("lists the root fields no accepted operation selects", () =>
    expect(report.unusedRootFields).toEqual([
      "Mutation.addLine",
      "Mutation.inviteMember",
      "Mutation.refreshSession",
      "Mutation.renameRecords",
      "Mutation.updateSetting",
      "Subscription.recordAdded"
    ]))
})
