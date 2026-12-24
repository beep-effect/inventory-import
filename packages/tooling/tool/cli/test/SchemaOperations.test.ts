/**
 * The schema ownership checker and the real idioms edit command agree on proven owners.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckFailed } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { hookCommand } from "../src/commands/Hook/Hook.command.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { IdiomHookOutput } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import { schemaOperationsCommand } from "../src/commands/Laws/Laws.command.ts"
import { scanSchemaOperations, schemaAdviceSite } from "../src/commands/Laws/internal/schemaOperationsCode.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { HookIO } from "./support/hookIO.ts"
import { json } from "./support/tree.ts"

const root = Str.replace(/\/$/, "")(new URL("../../../../../", import.meta.url).pathname)
const virtual = "packages/tooling/tool/cli/template-check"

const owner = `/**
 * A named wire schema.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
export class Wire extends S.Class<Wire>("Wire")({ value: S.String }) {
  static readonly decodeEffect = S.decodeEffect(Wire)
  static readonly initial = Wire.make({ value: "" })
}
`

const scan = (source: string) =>
  scanSchemaOperations({
    root,
    files: [],
    excluded: HashSet.empty(),
    templates: [
      { file: `${virtual}/owner.ts`, source: owner },
      { file: `${virtual}/caller.ts`, source }
    ]
  })

it("keeps global declarations out of a shared patch program", () => {
  const file = "packages/example/src/Read.ts"
  const read = 'import * as S from "effect/Schema"\nexport const read = S.decodeEffect(Wire)\n'
  const separate = (source: string) => schemaAdviceSite({ file, source }).separate
  expect(schemaAdviceSite({ file, source: read })).toEqual({ needed: true, separate: false })
  expect(separate(`${read}export declare namespace Wire { export type Encoded = string }`)).toBe(false)
  expect(separate(`${read}declare global { const form: HTMLFormElement }`)).toBe(true)
  expect(separate(`${read}declare module "other" { export const form: string }`)).toBe(true)
  expect(separate("const shared = 1")).toBe(true)
})

it("avoids loading imports for edits without an operation site", () => {
  const file = "packages/example/src/Leaf.ts"
  const source = 'import type { Big } from "./Big"; export type Leaf = Pick<Big, "key">'
  expect(schemaAdviceSite({ file, source }).needed).toBe(false)
  const ordinary = 'import { app } from "./Big"; const title = app.title; app.start()'
  expect(schemaAdviceSite({ file, source: ordinary }).needed).toBe(false)
  expect(schemaAdviceSite({ file, source: 'import "./init"; export const label = "is()"' }).needed).toBe(false)
})

it.each([
  'import { render } from "./Big"; render({ title: "ok" })',
  'import { run } from "./Big"; run(() => 1)',
  'import { emit } from "./Big"; emit("ready")',
  'import { save } from "./Big"; save([1, 2])'
])("avoids a type program for ordinary data and callbacks in %s", (source) => {
  expect(schemaAdviceSite({ file: "packages/example/src/Leaf.ts", source }).needed).toBe(false)
})

const imported = 'import * as S from "effect/Schema"\nimport { Wire } from "./owner"\n'

it.each([
  "S.decodeEffect(Wire)",
  'S["decodeEffect"](Wire)',
  "render({ decode: S.is(Wire) })",
  "start(() => S.encodeSync(Wire))",
  "const read = S.decodeUnknownOption; read(Wire)",
  "const { decodeResult: read } = S; read(Wire)",
  "const Schema = S; const read = Schema.is; read(Wire)",
  'import { is as fits } from "effect/Schema"; fits(Wire)',
  'import * as Parser from "effect/SchemaParser"; Parser.decodeSync(Wire)',
  "S.asserts(Wire, value)",
  "const Json = S.fromJsonString(S.Unknown)",
  "class Named { static readonly fits = S.is(Named) }",
  "class Named { static readonly is = S.is(Wire) }",
  "class Named { readonly is = S.is(Named) }",
  "class Named { static readonly is = S.is(Named.Wire) }",
  "const guards = { is: S.is(Wire) }",
  "const statics = (schema: S.Top) => ({ fits: S.is(schema) })",
  "const statics = (schema: S.Top) => ({ 'is': S.is(schema) })",
  "const statics = (owner: Owner) => ({ is: S.is(owner.schema) })"
])("builds a type program for the schema operation in %s", (source) => {
  expect(schemaAdviceSite({ file: "packages/example/src/View.tsx", source: imported + source }).needed).toBe(true)
})

it.each([
  "const Row = S.Struct({ wire: Wire })",
  "S.decodeEffect(Wire, { errors: 'all' })",
  "class Named { static readonly is = S.is(Named); static readonly equivalence = S.toEquivalence(this) }",
  "const statics = (schema: S.Top) => ({ is: S.is(schema) })",
  "const statics = function (schema: S.Top) { return { equivalence: S.toEquivalence(schema) } }",
  "const guard = { is: other.is(Wire) }"
])("builds no type program for the settled Schema use in %s", (source) => {
  expect(schemaAdviceSite({ file: "packages/example/src/View.tsx", source: imported + source }).needed).toBe(false)
})

it("misses a renamed re-export at the edit, which the repository law still refuses", () => {
  const source = 'import { read as go } from "./reexport.ts"\nimport { Wire } from "./owner.ts"\ngo(Wire)\n'
  expect(schemaAdviceSite({ file: "packages/example/src/Read.ts", source }).needed).toBe(false)
  const issues = scanSchemaOperations({
    root,
    files: [],
    excluded: HashSet.empty(),
    templates: [
      { file: `${virtual}/owner.ts`, source: owner },
      { file: `${virtual}/reexport.ts`, source: 'export { decodeEffect as read } from "effect/Schema"\n' },
      { file: `${virtual}/caller.ts`, source }
    ]
  })
  expect(A.map(issues, (issue) => issue.message)).toEqual(["Use Wire.decodeEffect for this schema operation."])
})

it.each([
  'const decode = (Wire["decodeEffect"] as Decoder)',
  "const guard = Wire.guards.Ready",
  "const ready = Wire.is.Ready",
  "const handle = Wire.mapDecodeError",
  "const seed = Wire.initial",
  "new FormData(form).getAll()",
  'const empty: Label = ""',
  "const initial = Wire.make({ value: 0 })",
  'const view = <span>{new FormData(form).get("name")}</span>'
])("leaves %s, which calls no Schema export by name, to the repository law", (source) => {
  expect(schemaAdviceSite({ file: "packages/example/src/View.tsx", source }).needed).toBe(false)
})

it("reports only reads of native form snapshots, including immutable aliases and dynamic keys", () => {
  const source = [
    "declare const form: HTMLFormElement, key: string",
    "new FormData(form).get('handoff')",
    "const snapshot = new globalThis.FormData(form)",
    "const alias = snapshot",
    "alias.get(key)",
    "alias.get('email')",
    "new FormData().get('file')",
    "fetch('/', { method: 'POST', body: new FormData(form) })",
    "function shadow(FormData: new (form: HTMLFormElement) => Map<string, string>) { return new FormData(form).get(key) }",
    "declare const managed: { handleSubmit(): void }",
    "managed.handleSubmit()",
    "const Snapshot = FormData",
    "new Snapshot(form).getAll('choice')",
    "new FormData(undefined).get('file')"
  ]
  expect(A.map(scan(A.join(source, "\n")), (issue) => issue.line)).toEqual([2, 5, 6, 13])
})

it("keeps imported constructors and locally named window objects outside the DOM-form rule", () => {
  const result = scanSchemaOperations({
    root,
    files: [],
    excluded: HashSet.empty(),
    templates: [
      {
        file: `${virtual}/local.ts`,
        source: "export declare class FormData { constructor(form: HTMLFormElement); get(key: string): string }"
      },
      {
        file: `${virtual}/consumer.ts`,
        source: A.join(
          [
            'import { FormData } from "./local.ts"',
            "declare const form: HTMLFormElement",
            "new FormData(form).get('name')",
            "function read(window: { FormData: typeof FormData }) { return new window.FormData(form).get('name') }"
          ],
          "\n"
        )
      }
    ]
  })
  expect(result).toEqual([])
})

const modes = ["Effect", "Exit", "Option", "Result", "Promise", "Sync"]
const factories = A.flatMap(["decode", "encode"], (direction) =>
  A.flatMap(["", "Unknown"], (input) => A.map(modes, (mode) => `${direction}${input}${mode}`))
)

it("recognizes every codec mode, a direct assertion and schema equivalence", () => {
  const source = A.join(
    [
      'import * as S from "effect/Schema"',
      'import { Wire } from "./owner.ts"',
      ...A.map(factories, (factory) => `S.${factory}(Wire)`),
      "S.asserts(Wire, {})",
      "S.toEquivalence(Wire)"
    ],
    "\n"
  )
  expect(A.map(scan(source), (issue) => issue.message)).toEqual([
    ...A.map(factories, (factory) => `Use Wire.${factory} for this schema operation.`),
    "Use Wire.asserts for this schema operation.",
    "Use Wire.equivalence for this schema operation."
  ])
})

it("follows imported, lexical and destructured aliases and knows the exact representation", () => {
  const issues = scan(`
import * as S from "effect/Schema"
import { decodeUnknownOption as read } from "effect/Schema"
import { Wire as Schema } from "./owner.ts"
const Name = Schema
const { decodeResult: readAgain } = S
read(Name)({})
readAgain(Name)
S.is(Schema)
S.encodeEffect(S.toCodecJson(Schema))
S.decodeUnknownOption(S.toType(Schema))
S.encodeEffect(S.fromJsonString(Schema))
S.decodeUnknownEffect(S.fromJsonString(S.Unknown))
const unknownJson = S.fromJsonString(S.Unknown)
const detached = Schema.decodeEffect
const initial = Schema.initial
`)
  expect(A.map(issues, (issue) => issue.message)).toEqual([
    "Use Name.decodeUnknownOption for this schema operation.",
    "Use Name.decodeResult for this schema operation.",
    "Use Schema.is for this schema operation.",
    "Use Schema.JsonValue.encodeEffect for this schema view.",
    "Use Schema.Decoded.decodeUnknownOption for this schema view.",
    "Use Schema.FromJson.encodeEffect for this schema view.",
    "Use UnknownValue.FromJson.decodeUnknownEffect for arbitrary JSON.",
    "Use UnknownValue.FromJson for arbitrary JSON.",
    "Read Schema.decodeEffect directly from its schema.",
    "Read Schema.initial directly from its schema."
  ])
})

it("recognizes a detached error translator and leaves a caller choosing recovery and an unrelated object alone", () => {
  const issues = scan(`
import * as S from "effect/Schema"
import * as Effect from "effect/Effect"
class Failed extends S.TaggedError<Failed>()("Failed", { message: S.String }) {
  static readonly mapRemoveError = (file: string) => Effect.mapError((e: Error) => Failed.make({ message: file + e.message }))
}
const remove = Failed.mapRemoveError
Effect.fail(new Error("reason")).pipe(Failed.mapRemoveError("state"))
const adapter = { mapRemoveError: (file: string) => file }
const external = adapter.mapRemoveError
`)
  expect(A.map(issues, (issue) => issue.message)).toEqual(["Read Failed.mapRemoveError directly from its schema."])
})

it("checks spelling inside proven attachments and leaves native kit, generic and parse-option uses quiet", () => {
  const issues = scan(`
import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { Wire } from "./owner.ts"
class Named extends S.Class<Named>("Named")({ word: S.String }) {
  static readonly checkWord = S.is(Named)
  static readonly readWord = S.decodeEffect(this)
}
const Other = S.String.pipe(
  withStatics((schema) => ({ compare: S.toEquivalence(schema), decodeOption: S.decodeOption(schema) }))
)
const Literal = LiteralKit(["Open", "Closed"])
Literal.is("Open")
Literal.is.Open("Open")
S.decodeUnknownEffect(Wire, { errors: "all" })
S.decodeEffect(S.String)
S.decodeEffect(S.fromJsonString(S.String))
const reading = <T extends S.Top>(schema: T) => S.decodeUnknownEffect(schema)
const madeFrom = (schema: S.Top) => {
  const local = S.Array(schema)
  return S.decodeUnknownEffect(local)
}
const shadowed = (S: { is: (value: unknown) => boolean }) => S.is(Wire)
const fixture = Wire.make({ value: "" })
`)
  expect(A.map(issues, (issue) => issue.message)).toEqual([
    "Name this schema member is.",
    "Name this schema member decodeEffect.",
    "Name this schema member equivalence."
  ])
})

it("finds an exact duplicate of a known literal preset and preserves other literals and fresh constructors", () => {
  const issues = scan(`
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { Wire } from "./owner.ts"
const Phase = LiteralKit(["Open", "Closed"]).pipe(withStatics((schema) => ({ initial: "Open" as const })))
type Phase = typeof Phase.Type
const initial: Phase = "Open"
const setup: Phase = "Open"
function independent() {
  const initial: Phase = "Closed"
  return initial
}
const fresh = Wire.make({ value: "" })
`)
  expect(A.map(issues, (issue) => issue.message)).toEqual(["Read Phase.initial directly from its schema."])
})

it("compares a literal constructor preset through an alias and keeps fresh or scenario data", () => {
  const issues = scan(`
import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema/LiteralKit"
class State extends S.Class<State>("State")({ value: S.String, count: S.Number }) {
  static readonly empty = State.make({ value: "", count: 0 })
}
const Alias = State
const emptyState = Alias.make({ count: 0, value: '' })
const emptyDiffers = Alias.make({ count: 1, value: '' })
const scenario = Alias.make({ count: 0, value: '' })
const emptyAgain = () => {
  const emptyState = Alias.make({ count: 0, value: '' })
  return emptyState
}
class MutableState extends S.Class<MutableState>("MutableState")({ values: S.Array(S.String) }) {
  static readonly empty = MutableState.make({ values: [] })
}
const emptyMutable = MutableState.make({ values: [] })
const Topic = LiteralKit(["Open", "Closed"])
const matchTopic = Topic.match
export const match = Topic.match
const isTopic = Topic.is
`)
  expect(A.map(issues, (issue) => issue.message)).toEqual([
    "Read Alias.empty directly from its schema.",
    "Read Topic.match directly from its schema.",
    "Read Topic.is directly from its schema."
  ])
})

it("derives only exact collection views and keeps anonymous field projections", () => {
  const issues = scan(`
import * as S from "effect/Schema"
import { Wire } from "./owner.ts"
const list = S.Array(Wire)
S.decodeEffect(list)
S.encodeEffect(S.Array(Wire))
S.encodeEffect(S.fromJsonString(S.Array(Wire)))
S.decodeEffect(Wire.pipe(S.Array, S.fromJsonString))
S.decodeOption(S.NonEmptyArray(Wire))
S.decodeEffect(S.ReadonlySet(Wire))
S.decodeEffect(S.Array(Wire.fields.value))
`)
  expect(A.map(issues, (issue) => issue.message)).toEqual([
    "Use Wire.Collection.decodeEffect for this schema view.",
    "Use Wire.Collection.encodeEffect for this schema view.",
    "Use Wire.Collection.FromJson.encodeEffect for this schema view.",
    "Use Wire.Collection.FromJson.decodeEffect for this schema view.",
    "Use Wire.NonEmptyCollection.decodeOption for this schema view.",
    "Use Wire.ReadonlySet.decodeEffect for this schema view."
  ])
})

it("keeps an exact patch witness while refusing its neighboring calls and a misplaced marker", () => {
  const proof = "packages/patches/test/alchemy-symbolic/03-a-schemas-own-guards/Witness.aggregate.ts"
  const fixture = `
import * as S from "effect/Schema"
const Word = S.String.check(S.isNonEmpty())
S.is(/* schema-operation-proof: 03-a-schemas-own-guards the prover reads the guard syntax. */ Word)("proof")
S.is(Word)("neighbor")
S.is(/* schema-operation-proof: 09-utc-day-and-kernel-id another patch's marker. */ Word)("wrong patch")
`
  const issues = scanSchemaOperations({
    root,
    files: [],
    excluded: HashSet.empty(),
    templates: [
      { file: proof, source: fixture },
      { file: `${virtual}/ordinary.ts`, source: fixture }
    ]
  })
  expect(A.map(issues, ({ file, line }) => [file, line])).toEqual([
    [proof, 5],
    [proof, 6],
    [`${virtual}/ordinary.ts`, 4],
    [`${virtual}/ordinary.ts`, 5],
    [`${virtual}/ordinary.ts`, 6]
  ])
})

const commands = Command.runWith(
  Command.make("beep").pipe(
    Command.withSubcommands([
      Command.make("laws").pipe(Command.withSubcommands([schemaOperationsCommand])),
      hookCommand
    ])
  ),
  {
    version: "0.0.0"
  }
)

const platform = Layer.mergeAll(NodeServices.layer, HookIO.layer, Digest.layerWebCrypto)
layer(Repo.layer({ cwd: root }).pipe(Layer.provideMerge(platform)))((it) => {
  it.effect(
    "refuses the caller in the law and returns advice without blocking the edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | HookIO | Effect.Services<ReturnType<typeof commands>>
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const io = yield* HookIO
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "schema-ownership-hook-" })
      const workspace = path.join(directory, "apps", "example")
      const file = path.join(workspace, "Use.ts")
      const neighbor = path.join(workspace, "Neighbor.ts")
      const source = `${owner}\nexport const decode = S.decodeUnknownResult(Wire)\n`
      const neighboringSource = `${owner}\nexport const checkNeighbor = S.is(Wire)\n`
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const started = yield* spawner.exitCode(ChildProcess.make("git", ["init", "--quiet"], { cwd: directory }))
      expect(started).toBe(0)
      yield* fs.makeDirectory(workspace, { recursive: true })
      yield* fs.writeFileString(
        path.join(directory, "package.json"),
        json({ name: "hook-fixture", workspaces: ["apps/*"] })
      )
      yield* fs.symlink(path.join(root, "node_modules"), path.join(directory, "node_modules"))
      yield* fs.writeFileString(file, source)
      yield* fs.writeFileString(neighbor, neighboringSource)
      yield* io.reset({ stdin: "", env: {} })
      const law = yield* commands(["laws", "schema-operations", file]).pipe(
        within(Repo.layer({ cwd: directory })),
        Effect.result
      )
      assertFailure(law, CheckFailed.make({}))
      yield* io.reset({ stdin: json({ tool_input: { file_path: file } }), env: {} })
      const mark = yield* consoleMark
      const edited = yield* commands(["hook", "idioms"]).pipe(Effect.result)
      const output = yield* io.output
      const [, errors] = yield* linesSince(mark)
      expect(errors).toEqual([])
      assertSuccess(edited, undefined)
      const hint = yield* IdiomHookOutput.FromJson.decodeEffect(output)
      expect(hint.hookSpecificOutput.additionalContext).toContain(
        "Use Wire.decodeUnknownResult for this schema operation."
      )
      expect(hint.hookSpecificOutput.additionalContext).not.toContain("Neighbor.ts")
      const stillThere = yield* fs.readFileString(neighbor)
      expect(stillThere).toBe(neighboringSource)
    })
  )
})
