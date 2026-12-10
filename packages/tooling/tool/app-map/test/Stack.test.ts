/**
 * `map stack` names the own app's stack from a saved capture and bundle with evidence for each finding, and its only
 * requests are the pinned rules and one DNS query per apex: the network and the resolver are fixtures here.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestSchema from "effect/testing/TestSchema"

import { UnknownValue } from "@beep/schema/Wire"

import { apexes, mergeFindings, readBundle, scanMarkers } from "../src/Stack.rules.ts"
import type { StackError } from "../src/Stack.schema.ts"
import { BundleMarker, Evidence, StackFinding, StackReport } from "../src/Stack.schema.ts"
import { readStack } from "../src/Stack.task.ts"
import type { StackDnsShape } from "../src/StackDns.service.ts"
import { StackDns } from "../src/StackDns.service.ts"
import { bundleMarkers } from "../src/StackMarkers.data.ts"
import { StackSources } from "../src/StackSources.service.ts"
import { Target } from "../src/Target.schema.ts"
import * as Fixture from "./fixtures/Stack.fixture.ts"

const rulesCommit = "7dba7bf3e8b4f25c6a5b4b2c9f5e7a0e73e6a1bf"
const signaturesCommit = "6f15a3fc3c2ef225555e5d8feed6a6d846e0369e"

/** Everything the run asked of the network and of the resolver. */
interface RequestLog {
  readonly urls: Ref.Ref<ReadonlyArray<string>>
  readonly apexes: Ref.Ref<ReadonlyArray<string>>
}

const newLog = Effect.gen(function* () {
  const urls = yield* Ref.make<ReadonlyArray<string>>([])
  const apexes = yield* Ref.make<ReadonlyArray<string>>([])
  return { urls, apexes } satisfies RequestLog
})

const bodyFor = (url: string): Effect.Effect<O.Option<string>, S.SchemaError> => {
  if (url === StackSources.signaturesAddress)
    return Effect.asSome(UnknownValue.FromJson.encodeEffect(Fixture.signatures))
  if (!Str.startsWith(StackSources.rulesAddress)(url)) return Effect.succeedNone
  const path = Str.slice(StackSources.rulesAddress.length)(url)
  return R.get(Fixture.rules, path).pipe(
    O.getOrElse(() => ({})),
    UnknownValue.FromJson.encodeEffect,
    Effect.asSome
  )
}

const services = (input: { readonly cache: string; readonly log: RequestLog }) => {
  const network = HttpClient.make((request) =>
    Ref.update(input.log.urls, A.append(request.url)).pipe(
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
    Ref.update(input.log.apexes, A.append(apex)).pipe(Effect.as([Fixture.txt]))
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
  const har = yield* UnknownValue.FromJson.encodeEffect(Fixture.capture)
  yield* fs.writeFileString(capture, har)
  yield* fs.makeDirectory(bundles)
  yield* fs.writeFileString(paths.join(bundles, Fixture.bundle.file), Fixture.bundle.text)
  return { folder, capture, bundles, cache: paths.join(folder, "cache"), target: ownApp(folder) }
})

const find = ({ report, name }: { readonly report: StackReport; readonly name: string }) => {
  const found = A.filter(report.findings, (finding) => finding.name === name)
  assertTrue(A.isReadonlyArrayNonEmpty(found), `a finding named ${name}`)
  return A.headNonEmpty(found)
}

/** Run the stack readers once with the fixture network and resolver, built fresh. */
const runOnce = Effect.fnUntraced(function* (input: {
  readonly files: Effect.Success<typeof saved>
  readonly log: RequestLog
}): Effect.fn.Return<StackReport, StackError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const context = yield* Layer.build(services({ cache: input.files.cache, log: input.log }))
  return yield* readStack({
    target: input.files.target,
    capture: input.files.capture,
    bundles: O.some(input.files.bundles)
  }).pipe(Effect.provideContext(context))
})

layer(NodeServices.layer)("map stack", (it) => {
  it.effect(
    "names the own app's stack, each finding with its evidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StackError | S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const files = yield* saved
      const log = yield* newLog
      const report = yield* runOnce({ files, log })
      const paths = yield* Path.Path
      const bundle = paths.join(files.bundles, Fixture.bundle.file)

      const vite = find({ report, name: "Vite" })
      expect(vite.kind).toBe("Observed")
      expect(vite.evidence[0]).toEqual(
        Evidence.cases.Capture.make({
          file: files.capture,
          entry: 0,
          part: "Html",
          name: O.none(),
          rule: "technologies/v.json#Vite.html[0]",
          matched: '<script type="module" crossorigin src="/assets/index-4f2a9c.js"'
        })
      )
      expect(find({ report, name: "Node.js" }).evidence[0]).toEqual(
        Evidence.cases.Implied.make({ by: "Vite", rule: "technologies/v.json#Vite.implies[0]" })
      )
      expect(find({ report, name: "Node.js" }).kind).toBe("Inferred")
      expect(find({ report, name: "React" }).evidence[0]).toEqual(
        Evidence.cases.Bundle.make({
          file: bundle,
          part: "Script",
          rule: "technologies/r.json#React.scripts[0]",
          matched: "react-dom.production.js"
        })
      )
      expect(find({ report, name: "Fixture Edge" }).evidence[0]).toEqual(
        Evidence.cases.Capture.make({
          file: files.capture,
          entry: 0,
          part: "Header",
          name: O.some("Server"),
          rule: "technologies/f.json#Fixture Edge.headers.Server[0]",
          matched: "fixture-edge"
        })
      )
      expect(find({ report, name: "Fixture Mail" }).evidence[0]).toEqual(
        Evidence.cases.Dns.make({
          apex: "example.test",
          rule: "technologies/f.json#Fixture Mail.dns.TXT[0]",
          answer: Fixture.txt
        })
      )
      expect(find({ report, name: "Fixture Session" }).evidence[0]).toEqual(
        Evidence.cases.Capture.make({
          file: files.capture,
          entry: 0,
          part: "Cookie",
          name: O.some("session"),
          rule: "technologies/f.json#Fixture Session.cookies.session[0]",
          matched: "session"
        })
      )
      const library = find({ report, name: "react" })
      expect(library).toMatchObject({ kind: "Observed", source: "LibrarySignature", version: O.some("19.2.0") })
      expect(library.vulnerabilities).toEqual(["CVE-0000-0001"])
      const key = find({ report, name: "auth.example.test" })
      expect(key).toMatchObject({ kind: "Inferred", source: "PageKey" })
      expect(key.evidence[0]).toEqual(
        Evidence.cases.Bundle.make({
          file: bundle,
          part: "Key",
          rule: "key#PublishableKeyHost",
          matched: "pk_test_YXV0… names auth.example.test"
        })
      )
      expect(report.dns).toEqual([{ apex: "example.test", answers: [Fixture.txt] }])

      const printed = yield* StackReport.FromJson.encodeEffect(report)
      expect(printed).not.toContain("never-read")
      expect(printed).not.toContain("pk_test_YXV0aC5leGFtcGxlLnRlc3Qk")
    }, Effect.scoped)
  )

  it.effect(
    "asks only the pinned commits, once, one DNS query per apex, and nothing of the target",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StackError | S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const files = yield* saved
      const log = yield* newLog
      yield* runOnce({ files, log })
      const urls = yield* Ref.get(log.urls)

      expect(StackSources.rulesAddress).toBe(
        `https://raw.githubusercontent.com/enthec/webappanalyzer/${rulesCommit}/src/`
      )
      expect(StackSources.signaturesAddress).toBe(
        `https://raw.githubusercontent.com/RetireJS/retire.js/${signaturesCommit}/repository/jsrepository-v5.json`
      )
      expect(A.sort(urls, Order.String)).toEqual(
        A.sort(
          [
            ...A.map(StackSources.ruleFiles, (file) => `${StackSources.rulesAddress}${file}`),
            StackSources.signaturesAddress
          ],
          Order.String
        )
      )
      expect(A.filter(urls, (url) => A.some(Fixture.ownHosts, (host) => new URL(url).host === host))).toEqual([])
      const firstApexes = yield* Ref.get(log.apexes)
      expect(firstApexes).toEqual(["example.test"])

      // A second run reads the cache: no request at all, and again one DNS query for the one apex.
      yield* runOnce({ files, log })
      const allUrls = yield* Ref.get(log.urls)
      const allApexes = yield* Ref.get(log.apexes)
      expect(allUrls).toHaveLength(StackSources.ruleFiles.length + 1)
      expect(allApexes).toEqual(["example.test", "example.test"])
    }, Effect.scoped)
  )
})

describe("map stack, pure parts", () => {
  it("gives no apex for an address or a one-label host", () => {
    expect(apexes(["localhost:5173", "127.0.0.1", "[::1]:8080"])).toEqual([])
    expect(apexes(["inventory.example.test", "api.inventory.example.test:8443"])).toEqual(["example.test"])
  })

  it("names React and React DOM with their versions from a minified build's own markers", () => {
    const file = "/saved/bundles/index-DbsPBNfJ.js"
    const value = A.join(
      [
        "var t=Symbol.for(`react.transitional.element`);",
        "e.useTransition=function(){return ie.H.useTransition()},e.version=`19.3.1`;",
        "e.useFormStatus=function(){return l.H.useHostTransitionStatus()},e.version=`19.3.1`;",
        "var k=`__reactFiber$`+r;"
      ],
      ""
    )
    const findings = scanMarkers({ markers: bundleMarkers, texts: readBundle({ file, value }).texts })
    expect(A.map(findings, (finding) => finding.name)).toEqual(["React", "React DOM"])
    const [react, dom] = findings
    expect(react?.source).toBe("BundleMarker")
    expect(react?.kind).toBe("Observed")
    expect(react?.version).toEqual(O.some("19.3.1"))
    expect(react?.evidence).toEqual([
      Evidence.cases.Bundle.make({
        file,
        part: "Script",
        rule: "marker#React.present[0]",
        matched: "Symbol.for(`react.transitional.element`)"
      }),
      Evidence.cases.Bundle.make({
        file,
        part: "Script",
        rule: "marker#React.version[0]",
        matched: "useTransition()},e.version=`19.3.1`"
      })
    ])
    expect(dom?.version).toEqual(O.some("19.3.1"))
    expect(dom?.evidence[0]).toEqual(
      Evidence.cases.Bundle.make({
        file,
        part: "Script",
        rule: "marker#React DOM.present[0]",
        matched: "__reactFiber$"
      })
    )
  })

  it("reads React's version from React DOM's version check when React's own export is not in the bundle", () => {
    const value = 'var a=Symbol.for("react.element");if(Yh!=="18.3.1")throw Error(i(527,Yh));'
    const [react] = scanMarkers({ markers: bundleMarkers, texts: readBundle({ file: "/saved/a.js", value }).texts })
    expect(react?.name).toBe("React")
    expect(react?.version).toEqual(O.some("18.3.1"))
    expect(react?.evidence[1]?.rule).toBe("marker#React.version[1]")
  })

  it("names Radix UI by its symbol, with no version", () => {
    const value = "typeof window<`u`&&(window[Symbol.for(`radix-ui`)]=!0);"
    const findings = scanMarkers({ markers: bundleMarkers, texts: readBundle({ file: "/saved/b.js", value }).texts })
    expect(A.map(findings, (finding) => finding.name)).toEqual(["Radix UI"])
    expect(findings[0]?.version).toEqual(O.none())
    expect(findings[0]?.evidence).toHaveLength(1)
  })

  it("names nothing in a script without markers, in a page body, or for a pattern that does not compile", () => {
    const plain = readBundle({ file: "/saved/c.js", value: "export const answer=42;" }).texts
    expect(scanMarkers({ markers: bundleMarkers, texts: plain })).toEqual([])
    const page = A.map(readBundle({ file: "/saved/d.html", value: "Symbol.for(`radix-ui`)" }).texts, (text) => ({
      ...text,
      script: false
    }))
    expect(scanMarkers({ markers: bundleMarkers, texts: page })).toEqual([])
    const broken = BundleMarker.make({ name: "Broken", categories: [], present: ["("], version: [] })
    const anything = readBundle({ file: "/saved/e.js", value: "(" }).texts
    expect(scanMarkers({ markers: [broken], texts: anything })).toEqual([])
  })

  it("StackFinding generates only valid values", () => {
    new TestSchema.Asserts(StackFinding).arbitrary().verifyGeneration()
  })

  it("keeps two versions of one name as two findings, and joins a finding with no version to the one version", () => {
    const found = (input: { readonly file: string; readonly version: O.Option<string> }) =>
      StackFinding.make({
        name: "React",
        kind: "Observed",
        source: "BundleMarker",
        version: input.version,
        categories: [],
        vulnerabilities: [],
        evidence: [
          Evidence.cases.Bundle.make({ file: input.file, part: "Script", rule: "marker#React", matched: "react" })
        ]
      })
    const files = (finding: StackFinding) =>
      A.map(finding.evidence, (evidence) => (Evidence.guards.Bundle(evidence) ? evidence.file : "-"))
    const split = mergeFindings([
      found({ file: "a.js", version: O.some("18.3.1") }),
      found({ file: "b.js", version: O.some("19.1.0") }),
      found({ file: "c.js", version: O.some("18.3.1") }),
      found({ file: "d.js", version: O.none() })
    ])
    expect(A.map(split, (finding) => [finding.version, files(finding)])).toEqual([
      [O.some("18.3.1"), ["a.js", "c.js"]],
      [O.some("19.1.0"), ["b.js"]],
      [O.none(), ["d.js"]]
    ])
    const joined = mergeFindings([
      found({ file: "a.js", version: O.none() }),
      found({ file: "b.js", version: O.some("19.1.0") })
    ])
    expect(A.map(joined, (finding) => [finding.version, files(finding)])).toEqual([
      [O.some("19.1.0"), ["a.js", "b.js"]]
    ])
  })

  it("BundleMarker generates only valid values", () => {
    new TestSchema.Asserts(BundleMarker).arbitrary().verifyGeneration()
  })
})
