/**
 * `map stack` names the own app's stack from a saved capture and bundle with evidence for each finding, and its only
 * requests are the pinned rules and one DNS query per apex: the network and the resolver are fixtures here.
 *
 * @packageDocumentation
 */

// @effect-diagnostics strictEffectProvide:off

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestSchema from "effect/testing/TestSchema"

import { apexes } from "../src/Stack.rules.ts"
import type { StackError } from "../src/Stack.schema.ts"
import { StackFinding, StackReport } from "../src/Stack.schema.ts"
import { readStack } from "../src/Stack.task.ts"
import type { StackDnsShape } from "../src/StackDns.service.ts"
import { StackDns } from "../src/StackDns.service.ts"
import { StackSources } from "../src/StackSources.service.ts"
import { Target } from "../src/Target.schema.ts"
import * as Fixture from "./fixtures/Stack.fixture.ts"

const rulesCommit = "7dba7bf3e8b4f25c6a5b4b2c9f5e7a0e73e6a1bf"
const signaturesCommit = "6f15a3fc3c2ef225555e5d8feed6a6d846e0369e"

/** Everything the run asked of the network and of the resolver. */
interface RequestLog {
  readonly urls: Array<string>
  readonly apexes: Array<string>
}

const json = S.encodeEffect(S.fromJsonString(S.Unknown))

const bodyFor = (url: string): Effect.Effect<O.Option<string>, S.SchemaError> => {
  if (url === StackSources.signaturesAddress) return Effect.asSome(json(Fixture.signatures))
  if (!Str.startsWith(StackSources.rulesAddress)(url)) return Effect.succeedNone
  const path = Str.slice(StackSources.rulesAddress.length)(url)
  return R.get(Fixture.rules, path).pipe(
    O.getOrElse(() => ({})),
    json,
    Effect.asSome
  )
}

const services = (input: { readonly cache: string; readonly log: RequestLog }) => {
  const network = HttpClient.make((request) =>
    Effect.sync(() => input.log.urls.push(request.url)).pipe(
      Effect.andThen(bodyFor(request.url)),
      Effect.map(
        O.match({
          onNone: () => HttpClientResponse.fromWeb(request, new Response("not here", { status: 404 })),
          onSome: (body) => HttpClientResponse.fromWeb(request, new Response(body))
        })
      ),
      Effect.orDie
    )
  )
  const txt: StackDnsShape["txt"] = (apex) =>
    Effect.sync(() => {
      input.log.apexes.push(apex)
      return [Fixture.txt]
    })
  const resolver = Layer.succeed(StackDns, StackDns.of({ txt }))
  return Layer.mergeAll(
    StackSources.layer(input.cache).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, network))),
    resolver
  )
}

const ownApp = (folder: string) =>
  Target.make({
    id: "own-app-fixture",
    hosts: [...Fixture.ownHosts],
    apiHost: "api.inventory.example.test",
    graphqlPaths: [],
    denyPaths: [],
    pace: { requestsPerMinute: 30, actionIntervalMs: 500 },
    folders: { raw: folder, lock: `${folder}/session.lock`, map: folder },
    capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [],
    rules: []
  })

const saved = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const folder = yield* fs.makeTempDirectoryScoped({ directory: "/tmp", prefix: "app-map-stack-" })
  const capture = paths.join(folder, "capture.har")
  const bundles = paths.join(folder, "bundles")
  const har = yield* json(Fixture.capture)
  yield* fs.writeFileString(capture, har)
  yield* fs.makeDirectory(bundles)
  yield* fs.writeFileString(paths.join(bundles, Fixture.bundle.file), Fixture.bundle.text)
  return { folder, capture, bundles, cache: paths.join(folder, "cache"), target: ownApp(folder) }
})

const find = ({ report, name }: { readonly report: StackReport; readonly name: string }) => {
  const found = A.findFirst(report.findings, (finding) => finding.name === name)
  expect(O.isSome(found), `a finding named ${name}`).toBe(true)
  return O.getOrThrow(found)
}

describe("map stack", () => {
  it.effect(
    "names the own app's stack, each finding with its evidence",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<
        void,
        StackError | S.SchemaError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const files = yield* saved
        const log: RequestLog = { urls: [], apexes: [] }
        const report = yield* readStack({
          target: files.target,
          capture: files.capture,
          bundles: O.some(files.bundles)
        }).pipe(Effect.provide(services({ cache: files.cache, log })))

        const vite = find({ report, name: "Vite" })
        expect(vite.kind).toBe("Observed")
        expect(vite.evidence[0]).toMatchObject({
          _tag: "Capture",
          entry: 0,
          part: "Html",
          rule: "technologies/v.json#Vite.html[0]"
        })
        expect(find({ report, name: "Node.js" }).evidence[0]).toMatchObject({
          _tag: "Implied",
          by: "Vite",
          rule: "technologies/v.json#Vite.implies[0]"
        })
        expect(find({ report, name: "Node.js" }).kind).toBe("Inferred")
        expect(find({ report, name: "React" }).evidence[0]).toMatchObject({
          _tag: "Bundle",
          part: "Script",
          rule: "technologies/r.json#React.scripts[0]",
          matched: "react-dom.production.js"
        })
        expect(find({ report, name: "Fixture Edge" }).evidence[0]).toMatchObject({
          _tag: "Capture",
          part: "Header",
          name: O.some("Server"),
          matched: "fixture-edge"
        })
        expect(find({ report, name: "Fixture Mail" }).evidence[0]).toMatchObject({
          _tag: "Dns",
          apex: "example.test",
          answer: Fixture.txt
        })
        expect(find({ report, name: "Fixture Session" }).evidence[0]).toMatchObject({
          _tag: "Capture",
          part: "Cookie",
          matched: "session"
        })
        const library = find({ report, name: "react" })
        expect(library).toMatchObject({ kind: "Observed", source: "LibrarySignature", version: O.some("19.2.0") })
        expect(library.vulnerabilities).toEqual(["CVE-0000-0001"])
        const key = find({ report, name: "auth.example.test" })
        expect(key).toMatchObject({ kind: "Inferred", source: "PageKey" })
        expect(key.evidence[0]).toMatchObject({ _tag: "Bundle", part: "Key", rule: "key#PublishableKeyHost" })
        expect(report.dns).toEqual([{ apex: "example.test", answers: [Fixture.txt] }])

        const printed = yield* S.encodeEffect(S.fromJsonString(StackReport))(report)
        expect(printed).not.toContain("never-read")
        expect(printed).not.toContain("pk_test_YXV0aC5leGFtcGxlLnRlc3Qk")
      },
      Effect.scoped,
      Effect.provide(NodeServices.layer)
    )
  )

  it.effect(
    "asks only the pinned commits, once, one DNS query per apex, and nothing of the target",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<
        void,
        StackError | S.SchemaError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const files = yield* saved
        const log: RequestLog = { urls: [], apexes: [] }
        const run = readStack({ target: files.target, capture: files.capture, bundles: O.some(files.bundles) })
        yield* run.pipe(Effect.provide(services({ cache: files.cache, log })))

        expect(StackSources.rulesAddress).toBe(
          `https://raw.githubusercontent.com/enthec/webappanalyzer/${rulesCommit}/src/`
        )
        expect(StackSources.signaturesAddress).toBe(
          `https://raw.githubusercontent.com/RetireJS/retire.js/${signaturesCommit}/repository/jsrepository-v5.json`
        )
        expect(A.sort(log.urls, Order.String)).toEqual(
          A.sort(
            [
              ...A.map(StackSources.ruleFiles, (file) => `${StackSources.rulesAddress}${file}`),
              StackSources.signaturesAddress
            ],
            Order.String
          )
        )
        expect(A.filter(log.urls, (url) => A.some(Fixture.ownHosts, (host) => new URL(url).host === host))).toEqual([])
        expect(log.apexes).toEqual(["example.test"])

        // A second run reads the cache: no request at all, and again one DNS query for the one apex.
        yield* run.pipe(Effect.provide(services({ cache: files.cache, log })))
        expect(log.urls).toHaveLength(StackSources.ruleFiles.length + 1)
        expect(log.apexes).toEqual(["example.test", "example.test"])
      },
      Effect.scoped,
      Effect.provide(NodeServices.layer)
    )
  )

  it("gives no apex for an address or a one-label host", () => {
    expect(apexes(["localhost:5173", "127.0.0.1", "[::1]:8080"])).toEqual([])
    expect(apexes(["inventory.example.test", "api.inventory.example.test:8443"])).toEqual(["example.test"])
  })

  it("StackFinding generates only valid values", () => {
    new TestSchema.Asserts(StackFinding).arbitrary().verifyGeneration()
  })
})
