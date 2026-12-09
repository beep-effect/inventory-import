/**
 * `map validate` passes a store of the parts the map commands write and rebuilds its tables and manifest, and fails a
 * store that holds a raw capture file, a file no command writes, a part that does not decode, a secret's value, or a
 * raw reference inside a repository, and a repository that tracks a raw capture file outside a fixture folder.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestSchema from "effect/testing/TestSchema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { MapStore } from "../src/MapStore.service.ts"
import type { SecretReaderShape } from "../src/SecretReader.service.ts"
import { SecretReader } from "../src/SecretReader.service.ts"
import { inFixtureFolder, isWorkingFile, rawKindOf, storePartOf, trackedFindings } from "../src/Store.rules.ts"
import type { RawKind } from "../src/Store.schema.ts"
import {
  ComponentRow,
  OperationRow,
  ShapeRow,
  StateRow,
  StoreError,
  StoreFinding,
  StoreInvalid,
  StoreValidation,
  TransitionRow
} from "../src/Store.schema.ts"
import { CaptureManifest, Target } from "../src/Target.schema.ts"
import { validateStore } from "../src/Validate.task.ts"

const secret = "s3cr3t-session-value-7f1c"
const reference = "op://Vault/Item/field"

const ownApp = (input: { readonly store: string; readonly raw: string }) =>
  Target.make({
    id: "own-app-fixture",
    hosts: ["localhost:5173"],
    apiHost: "localhost:5173",
    apiPaths: ["/api/"],
    graphqlPaths: [],
    denyPaths: ["/api/auth"],
    pace: { requestsPerMinute: 30, actionIntervalMs: 500 },
    folders: { raw: input.raw, lock: `${input.raw}/session.lock`, map: input.store },
    capture: { denyRoutes: ["/sign-in"], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [reference],
    rules: []
  })

const hash = (digit: string) => Str.repeat(digit, 64)

const ActionJson = S.String.pipe(
  S.fromJsonString,
  withStatics((codec) => ({ encodeResult: S.encodeResult(codec) }))
)

const StatesTable = StateRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

const graphText = (input: { readonly snapshots: string; readonly action: string }) => `{
  "target": "own-app-fixture",
  "driver": "playwright-cli 0.1.25",
  "harness": "claude-code test",
  "states": [
    {
      "id": "597a507f1f4cef95",
      "route": "/people",
      "tabs": [],
      "hash": "${hash("a")}",
      "snapshot": { "path": "${input.snapshots}/s001.md", "sha256": "${hash("b")}" },
      "links": ["/items", "/people"],
      "seenAt": "2026-12-06T03:01:30.913Z"
    },
    {
      "id": "1d853df4936e6c86",
      "route": "/people",
      "overlay": { "role": "dialog", "name": "Add a person" },
      "tabs": [],
      "hash": "${hash("c")}",
      "snapshot": { "path": "${input.snapshots}/s002.md", "sha256": "${hash("d")}" },
      "links": [],
      "seenAt": "2026-12-06T03:01:31.000Z"
    }
  ],
  "transitions": [{ "from": "597a507f1f4cef95", "to": "1d853df4936e6c86", "action": ${ActionJson.encodeResult(input.action).pipe(Result.getOrThrow)} }]
}`

const plain = 'click button "Add a person"'

const secrets = Layer.sync(SecretReader, () => {
  const read: SecretReaderShape["read"] = () => Effect.succeed(Redacted.make(secret))
  return SecretReader.of({ read })
})

const git = Effect.fnUntraced(function* (input: {
  readonly cwd: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<void, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner> {
  const code = yield* Effect.scoped(
    ChildProcessSpawner.ChildProcessSpawner.use((spawner) =>
      spawner
        .spawn(ChildProcess.make("git", [...input.args], { cwd: input.cwd, stdout: "pipe", stderr: "ignore" }))
        .pipe(Effect.flatMap((handle) => handle.stdout.pipe(Stream.runDrain, Effect.andThen(handle.exitCode))))
    )
  )
  expect(code).toBe(0)
})

/** A store and a snapshot folder outside every repository, and a repository of its own with the files it tracks. */
const setUp = Effect.fnUntraced(function* (input: { readonly tracked: ReadonlyArray<string> }): Effect.fn.Return<
  {
    readonly store: string
    readonly raw: string
    readonly repository: string
    readonly target: Target
    readonly save: (input: {
      readonly file: string
      readonly text: string
    }) => Effect.Effect<void, PlatformError.PlatformError>
  },
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ directory: "/tmp", prefix: "app-map-validate-" })
  const store = paths.join(root, "map")
  const raw = paths.join(root, "raw")
  const repository = paths.join(root, "repository")
  yield* fs.makeDirectory(store, { recursive: true })
  yield* fs.makeDirectory(raw, { recursive: true })
  yield* fs.makeDirectory(repository, { recursive: true })
  yield* git({ cwd: repository, args: ["init", "--quiet"] })
  yield* fs.writeFileString(paths.join(repository, "README.md"), "a repository\n")
  yield* Effect.forEach(
    input.tracked,
    (file) =>
      fs
        .makeDirectory(paths.dirname(paths.join(repository, file)), { recursive: true })
        .pipe(Effect.andThen(fs.writeFileString(paths.join(repository, file), "planted\n"))),
    { concurrency: 1, discard: true }
  )
  yield* git({ cwd: repository, args: ["add", "--all"] })
  const save = ({ file, text }: { readonly file: string; readonly text: string }) =>
    fs
      .makeDirectory(paths.dirname(paths.join(store, file)), { recursive: true })
      .pipe(Effect.andThen(fs.writeFileString(paths.join(store, file), text)))
  return { store, raw, repository, target: ownApp({ store, raw }), save }
})

const services = Layer.mergeAll(NodeServices.layer, MapStore.layer.pipe(Layer.provide(NodeServices.layer)), secrets)

type Needs =
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
  | MapStore
  | SecretReader
  | ChildProcessSpawner.ChildProcessSpawner

const run = (saved: { readonly target: Target; readonly store: string; readonly repository: string }) =>
  validateStore({ target: saved.target, targetDirectory: saved.store, repository: saved.repository })

const rawFindings = (report: StoreValidation) =>
  A.flatMap(report.findings, (finding) =>
    StoreFinding.guards.RawFile(finding) ? [[finding.file, finding.kind, finding.place] as const] : []
  )

describe("map validate, pure parts", () => {
  it("names each raw kind by its file name, and nothing else", () => {
    const named: ReadonlyArray<readonly [string, RawKind]> = [
      ["run-1/requests.har", "Har"],
      ["own-api.har.json", "Har"],
      ["trace.zip", "Trace"],
      ["walk.trace", "Trace"],
      ["walk.webm", "Video"],
      ["walk.mp4", "Video"],
      ["components/shot-0001.png", "Screenshot"],
      ["page.jpeg", "Screenshot"],
      ["walk-1_5s-4s.gif", "Clip"],
      ["storage-state.json", "SessionFile"],
      ["cookies.txt", "SessionFile"],
      ["profile/Local State", "BrowserProfile"],
      ["profile/Default/Preferences", "BrowserProfile"],
      ["profile/DevToolsActivePort", "BrowserProfile"]
    ]
    expect(A.map(named, ([file]) => rawKindOf(file))).toEqual(A.map(named, ([, kind]) => O.some(kind)))
    expect(
      A.map(["states.json", "session-check.json", "Session.runtime.ts", "shapes.json", "README.md"], rawKindOf)
    ).toEqual([O.none(), O.none(), O.none(), O.none(), O.none()])
  })

  it("leaves fixture folders and images out of the repository's check", () => {
    expect(inFixtureFolder("packages/tooling/tool/app-map/test/fixtures/shapes/own-api.har.json")).toBe(true)
    expect(inFixtureFolder("fixtures.har")).toBe(false)
    const found = trackedFindings([
      "packages/tooling/tool/app-map/test/fixtures/shapes/own-api.har.json",
      "apps/inventory/public/favicon-32.png",
      "docs/qa/result.webp",
      "captures/requests.har",
      "captures/walk.webm",
      "captures/storage-state.json"
    ])
    expect(A.map(found, (finding) => (StoreFinding.guards.RawFile(finding) ? finding.file : ""))).toEqual([
      "captures/requests.har",
      "captures/walk.webm",
      "captures/storage-state.json"
    ])
  })

  it("names each part of the store by its path", () => {
    expect(
      A.map(
        [
          "states.json",
          "walk-2.states.json",
          "components-run-7Hpg7X.json",
          "tokens-run-7Hpg7X.json",
          "shapes.json",
          "GetApiV1PeopleResponse.schema.json",
          "GetApiV1PeopleResponse.ts",
          "openapi.json",
          "manifest.json",
          "tables/states.json",
          "tables/other.json",
          ".states.json.writing",
          "notes.txt"
        ],
        storePartOf
      )
    ).toEqual([
      O.some("StateGraph"),
      O.some("StateGraph"),
      O.some("Components"),
      O.some("Tokens"),
      O.some("Shapes"),
      O.some("JsonSchema"),
      O.some("SchemaModule"),
      O.some("OpenApi"),
      O.some("Manifest"),
      O.some("Table"),
      O.none(),
      O.none(),
      O.none()
    ])
  })

  it("tells a graph's lock and a write cut off from a file no command writes", () => {
    const uuid = "3f2a9c1e-7b4d-4e8a-9c0d-1a2b3c4d5e6f"
    expect(
      A.filter(
        [
          ".states.json.lock",
          ".walk-2.states.json.lock",
          `.states.json.${uuid}.writing`,
          ".states.json.writing",
          ".manifest.json.writing",
          "tables/.states.json.writing",
          ".notes.txt.writing",
          ".manifest.json.lock",
          "tables/.states.json.lock",
          "tables/.other.json.writing",
          "deep/.states.json.writing",
          "states.json"
        ],
        isWorkingFile
      )
    ).toEqual([
      ".states.json.lock",
      ".walk-2.states.json.lock",
      `.states.json.${uuid}.writing`,
      ".states.json.writing",
      ".manifest.json.writing",
      "tables/.states.json.writing"
    ])
  })

  it("the rows, the findings and the report generate only valid values", () => {
    new TestSchema.Asserts(StateRow).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TransitionRow).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ComponentRow).arbitrary().verifyGeneration()
    new TestSchema.Asserts(OperationRow).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ShapeRow).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StoreFinding).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StoreValidation).arbitrary().verifyGeneration()
  })

  it("the store's errors generate only valid values", () => {
    new TestSchema.Asserts(StoreError).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StoreInvalid).arbitrary().verifyGeneration()
  })
})

layer(services)("map validate", (it) => {
  it.effect(
    "passes a store of a state graph, and writes its tables and its capture manifest",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StoreError | PlatformError.PlatformError | S.SchemaError,
      Needs
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const saved = yield* setUp({ tracked: ["packages/x/test/fixtures/own-api.har.json", "docs/qa/result.webp"] })
      yield* saved.save({ file: "states.json", text: graphText({ snapshots: saved.raw, action: plain }) })
      const report = yield* run(saved)
      expect(report.findings).toEqual([])
      expect(report.written).toBe(true)
      expect(report.files).toBe(1)
      expect(report.rows).toBe(3)
      expect(report.raw).toBe(2)
      const states = yield* fs.readFileString(paths.join(saved.store, "tables", "states.json"))
      const rows = yield* StatesTable.decodeEffect(states)
      expect(A.map(rows, (row) => [row.route, O.getOrNull(row.overlayName)])).toEqual([
        ["/people", null],
        ["/people", "Add a person"]
      ])
      const manifest = yield* fs.readFileString(paths.join(saved.store, "manifest.json"))
      const decoded = yield* CaptureManifest.FromJson.decodeEffect(manifest)
      expect(A.map(decoded.files, (file) => paths.basename(file.path))).toEqual(["s001.md", "s002.md"])
    })
  )

  it.effect(
    "passes a store with a graph's lock and writes cut off, looks through them for secrets, and rebuilds over them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StoreError | PlatformError.PlatformError, Needs> {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const saved = yield* setUp({ tracked: [] })
      yield* saved.save({ file: "states.json", text: graphText({ snapshots: saved.raw, action: plain }) })
      yield* saved.save({ file: ".states.json.lock", text: "" })
      yield* saved.save({ file: "tables/.states.json.writing", text: "[" })
      yield* saved.save({ file: ".manifest.json.writing", text: "{" })
      const clean = yield* run(saved)
      expect(clean.findings).toEqual([])
      expect(clean.written).toBe(true)
      const leftover = yield* fs.exists(paths.join(saved.store, "tables", ".states.json.writing"))
      expect(leftover).toBe(false)

      yield* saved.save({
        file: ".states.json.3f2a9c1e-7b4d-4e8a-9c0d-1a2b3c4d5e6f.writing",
        text: graphText({ snapshots: saved.raw, action: `type "${secret}" in Password` })
      })
      const leaked = yield* run(saved)
      expect(A.map(leaked.findings, (finding) => [finding._tag, finding.file])).toEqual([
        ["SecretValue", ".states.json.3f2a9c1e-7b4d-4e8a-9c0d-1a2b3c4d5e6f.writing"]
      ])
    })
  )

  it.effect(
    "lists the whole repository's tracked files from a folder inside it, and finds a repository behind a link",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StoreError | PlatformError.PlatformError, Needs> {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const store = yield* MapStore
      const saved = yield* setUp({ tracked: ["packages/x/a.har", "docs/b.md"] })
      const fromInside = yield* store.tracked(paths.join(saved.repository, "packages"))
      expect(fromInside).toEqual(["README.md", "docs/b.md", "packages/x/a.har"])
      // A link to a folder inside the repository: no folder above the link's own path is one.
      const linked = paths.join(paths.dirname(saved.store), "linked")
      yield* fs.symlink(paths.join(saved.repository, "packages", "x"), linked)
      const behindLink = yield* store.inRepository(paths.join(linked, "shots", "not-yet.png"))
      expect(behindLink).toBe(true)
      const outside = yield* store.inRepository(paths.join(saved.raw, "not-yet", "s001.md"))
      expect(outside).toBe(false)
    })
  )

  const planted: ReadonlyArray<readonly [string, RawKind]> = [
    ["requests.har", "Har"],
    ["trace.zip", "Trace"],
    ["walk.webm", "Video"],
    ["shot-0001.png", "Screenshot"],
    ["walk-1_5s-4s.gif", "Clip"],
    ["storage-state.json", "SessionFile"],
    ["profile/Default/Preferences", "BrowserProfile"]
  ]

  for (const [file, kind] of planted) {
    it.effect(
      `fails when a ${kind} is planted in the store, and writes no table`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StoreError | PlatformError.PlatformError, Needs> {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const saved = yield* setUp({ tracked: [] })
        yield* saved.save({ file: "states.json", text: graphText({ snapshots: saved.raw, action: plain }) })
        yield* saved.save({ file, text: "planted\n" })
        const report = yield* run(saved)
        expect(rawFindings(report)).toEqual([[file, kind, "Store"]])
        expect(report.written).toBe(false)
        const tableWritten = yield* fs.exists(paths.join(saved.store, "tables", "states.json"))
        expect(tableWritten).toBe(false)
        const manifestWritten = yield* fs.exists(paths.join(saved.store, "manifest.json"))
        expect(manifestWritten).toBe(false)
      })
    )
  }

  it.effect(
    "fails when the repository tracks a HAR, a trace, a video, a session file or a browser profile outside a fixture folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StoreError | PlatformError.PlatformError, Needs> {
      const saved = yield* setUp({
        tracked: [
          "captures/requests.har",
          "captures/trace.zip",
          "captures/walk.webm",
          "captures/storage-state.json",
          "captures/profile/Local State",
          "packages/x/test/fixtures/own-api.har.json",
          "docs/qa/result.webp"
        ]
      })
      yield* saved.save({ file: "states.json", text: graphText({ snapshots: saved.raw, action: plain }) })
      const report = yield* run(saved)
      expect(rawFindings(report)).toEqual([
        ["captures/profile/Local State", "BrowserProfile", "Repository"],
        ["captures/requests.har", "Har", "Repository"],
        ["captures/storage-state.json", "SessionFile", "Repository"],
        ["captures/trace.zip", "Trace", "Repository"],
        ["captures/walk.webm", "Video", "Repository"]
      ])
      expect(report.written).toBe(false)
    })
  )

  it.effect(
    "fails on a secret's value, a part that does not decode, a file no command writes and a snapshot inside a repository",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StoreError | PlatformError.PlatformError, Needs> {
      const saved = yield* setUp({ tracked: [] })
      yield* saved.save({
        file: "states.json",
        text: graphText({ snapshots: saved.raw, action: `type "${secret}" in Password` })
      })
      yield* saved.save({ file: "walk-2.states.json", text: graphText({ snapshots: saved.repository, action: plain }) })
      yield* saved.save({ file: "shapes.json", text: "{ not json" })
      yield* saved.save({ file: "notes.txt", text: "a note\n" })
      const report = yield* run(saved)
      expect(A.map(report.findings, (finding) => [finding._tag, finding.file])).toEqual([
        ["UnknownFile", "notes.txt"],
        ["Undecodable", "shapes.json"],
        ["SecretValue", "states.json"],
        ["RawReferenceInRepository", "walk-2.states.json"],
        ["RawReferenceInRepository", "walk-2.states.json"]
      ])
      expect(report.written).toBe(false)
    })
  )
})
