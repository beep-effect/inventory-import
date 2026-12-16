/**
 * Scanner ordering, shared parsing and persisted hint keys for the idiom hook.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { constFalse, constTrue, dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { ParseResult } from "oxc-parser"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { idiomHints } from "../src/commands/Hook/EditHook.task.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { recordIdiomHints } from "../src/commands/Hook/RecordIdioms.rules.ts"
import type { IdiomScanner } from "../src/commands/IdiomHook/IdiomHook.rules.ts"
import { parseIdiomSource } from "../src/commands/IdiomHook/IdiomHook.rules.ts"
import type { IdiomScanSource } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import { IdiomHookOutput } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import { idiomHookOutput } from "../src/commands/IdiomHook/IdiomHook.task.ts"
import { schemaIdiomHookOutput } from "../src/commands/SchemaIdioms/SchemaIdiomsHook.task.ts"

const SOURCE = "export const a = 1; // TODO first\nexport const b = 2; // TODO second\n"

const todoLines = (text: string): ReadonlyArray<string> =>
  A.filter(Str.split(text, "\n"), (line) => Str.isNonEmpty(line) && !Str.startsWith("//")(line))

const todoScanner: IdiomScanner<string> = {
  id: "todo",
  accepts: Str.endsWith(".ts"),
  hints: dual(2, (source: IdiomScanSource, parsed: ParseResult): ReadonlyArray<string> =>
    A.isReadonlyArrayNonEmpty(parsed.errors) ? A.empty() : todoLines(source.text)
  ),
  keyParts: (hint) => [hint],
  render: (hints) => `[todo] ${A.join(hints, " / ")}`
}

const countScanner: IdiomScanner<number> = {
  id: "count",
  accepts: constTrue,
  hints: dual(2, (source: IdiomScanSource, _parsed: ParseResult): ReadonlyArray<number> => [Str.length(source.text)]),
  keyParts: (hint) => ["length", `${hint}`],
  render: (hints) => `[count] ${A.join(A.map(hints, String), ",")}`
}

const silentScanner: IdiomScanner<string> = {
  id: "silent",
  accepts: constTrue,
  hints: dual(2, (_source: IdiomScanSource, _parsed: ParseResult): ReadonlyArray<string> => A.empty()),
  keyParts: (hint) => [hint],
  render: () => "[silent]"
}

const refusingScanner: IdiomScanner<string> = {
  id: "refusing",
  accepts: constFalse,
  hints: dual(2, (_source: IdiomScanSource, _parsed: ParseResult): ReadonlyArray<string> => ["never"]),
  keyParts: (hint) => [hint],
  render: () => "[refusing]"
}

const StateEntries = S.String.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

const contextOf = (output: O.Option<string>) =>
  O.match(output, {
    onNone: () => Effect.succeed(""),
    onSome: (line) =>
      Effect.map(IdiomHookOutput.FromJson.decodeEffect(line), (decoded) => decoded.hookSpecificOutput.additionalContext)
  })

const writePayload: {
  (content: string): (file: string) => Effect.Effect<string, S.SchemaError, never>
  (file: string, content: string): Effect.Effect<string, S.SchemaError, never>
} = dual(2, (file: string, content: string): Effect.Effect<string, S.SchemaError, never> =>
  UnknownValue.FromJson.encodeEffect({ session_id: "s1", tool_name: "Write", tool_input: { file_path: file, content } })
)

interface SourceFile {
  readonly root: string
  readonly file: string
}
type SourceFileEffect = Effect.Effect<
  SourceFile,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
>
const sourceFile: {
  (text: string): (self: string) => SourceFileEffect
  (self: string, text: string): SourceFileEffect
} = dual(
  2,
  Effect.fn("IdiomHookTest.sourceFile")(function* (
    self: string,
    text: string
  ): Effect.fn.Return<SourceFile, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root = yield* fs.makeTempDirectoryScoped()
    const file = path.join(root, self)
    yield* fs.writeFileString(file, text)
    return { root, file }
  })
)

layer(NodeServices.layer.pipe(Layer.provideMerge(Digest.layerWebCrypto)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "joins one message per scanner with new hints, in scanner order",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const path = yield* Path.Path
      const { root, file } = yield* sourceFile("Todo.ts", SOURCE)
      const stdin = yield* writePayload(file, SOURCE)
      const scanners = [refusingScanner, silentScanner, todoScanner, countScanner]
      const state = O.some(path.join(root, "state.json"))
      const first = yield* idiomHookOutput(scanners, stdin, state)
      const context = yield* contextOf(first)
      expect(Str.split(context, "\n")).toEqual([
        "[todo] export const a = 1; // TODO first / export const b = 2; // TODO second",
        `[count] ${Str.length(SOURCE)}`
      ])
      const again = yield* idiomHookOutput(scanners, stdin, state)
      assertNone(again)
    })
  )

  it.effect(
    "prints nothing when no scanner accepts the file or none has hints",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const { file } = yield* sourceFile("Todo.ts", SOURCE)
      const stdin = yield* writePayload(file, SOURCE)
      const refused = yield* idiomHookOutput([refusingScanner], stdin, O.none())
      const silent = yield* idiomHookOutput([silentScanner], stdin, O.none())
      const noScanners = yield* idiomHookOutput([], stdin, O.none())
      assertNone(refused)
      assertNone(silent)
      assertNone(noScanners)
    })
  )

  it.effect(
    "parses a file once for every scanner, as TSX when the path says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const tsx = parseIdiomSource("View.tsx", "export const v = <div />;\n")
      const ts = parseIdiomSource("export const v = <div />;\n")("View.ts")
      expect([A.length(tsx.errors), A.isReadonlyArrayNonEmpty(ts.errors)]).toEqual([0, true])
      const { file } = yield* sourceFile("Broken.ts", "export const = ;\n")
      const stdin = yield* writePayload(file, "export const = ;\n")
      const broken = yield* idiomHookOutput([todoScanner], stdin, O.none())
      assertNone(broken)
    })
  )

  it.effect(
    "keys a schema idiom hint by the digest of its session, file, field and kind, as before the split",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      Scope.Scope | FileSystem.FileSystem | Path.Path | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const text = 'import * as S from "effect/Schema";\nexport const Wire = S.Struct({ timeoutMs: S.Number });\n'
      const root = yield* fs.makeTempDirectoryScoped()
      const file = "fixtures/Wire.ts"
      const statePath = path.join(root, "state.json")
      const stdin = yield* writePayload(file, text)
      const output = yield* schemaIdiomHookOutput(stdin, O.some(statePath)).pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          readFileString: (name, encoding) => (name === file ? Effect.succeed(text) : fs.readFileString(name, encoding))
        })
      )
      assertTrue(O.isSome(output))
      const stored = yield* fs.readFileString(statePath).pipe(Effect.flatMap(StateEntries.decodeEffect))
      expect(stored).toEqual(["d7502500279f0e5b01fd816df84d65b2d5019e2aaf97328130caa7a6da79350f"])
    })
  )
})

// The earlier operation may replace a later resource, as in REC-3801.
const rawOperations = `import * as A from "effect/Array"
import type * as Rec from "effect/Record"
const parse = (resources: Rec.ReadonlyRecord<string, Resource>) =>
  A.map(Object.entries(resources), ([name, resource]) => parseOperations(name, resource.operations))
`

// Evaluating either expression first can change what the spread reads (SET-01).
const dictionaryUpdate = `const update = (rows: Record<string, Row>) =>
  ({ ...rows, [nextKey()]: nextRow() })
`

describe("Record edit advice", () => {
  it("locates eager traversal and explains when to keep the snapshot", () => {
    const hints = recordIdiomHints({ file: "operations.ts", source: rawOperations })
    expect(hints).toHaveLength(1)
    expect(hints[0]).toMatch(/^Line 4  Consider R\.collect/)
    expect(hints[0]).toContain("reads all values before the first callback")
    expect(hints[0]).toContain("getters, proxies or callback writes")
    expect(hints[0]).toContain("key then value")
  })

  it("recognizes a snapshot through imported Effect namespaces", () => {
    const source = `import * as Dict from "effect/Record"
import * as List from "effect/Array"
const visit = (rows: Dict.ReadonlyRecord<string, Row>) =>
  List.map(Dict.toEntries(rows), ([key, row]) => inspect(key, row))`
    expect(recordIdiomHints({ file: "rows.ts", source })).toEqual([expect.stringContaining("R.collect")])
  })

  it("locates a spread update once and explains the evaluation order", () => {
    const source = `${dictionaryUpdate}const other = (byId: Record<string, Row>) => ({ ...byId, [id]: row })`
    const hints = recordIdiomHints({ file: "rows.ts", source })
    expect(hints).toHaveLength(1)
    expect(hints[0]).toMatch(/^Line 2  Consider R\.set/)
    expect(hints[0]).toContain("moving the key and replacement expressions before the copy")
    expect(hints[0]).toContain("The spread reads the old values first")
  })

  it("recognizes native map on a snapshot of an explicitly annotated dictionary", () => {
    const source = `const visit = (byId: Record<string, Row>) =>
      Object.entries(byId).map(([id, row]) => visitRow(id, row))
    `
    expect(recordIdiomHints({ file: "rows.ts", source })).toEqual([expect.stringContaining("R.collect")])
  })

  it.each([
    ["untyped spread", "const update = (row: Row) => ({ ...row, [nextKey()]: nextRow() })"],
    ["a finite key type", 'const update = (row: Record<"id" | "name", string>) => ({ ...row, [key]: value })'],
    ["a fixed field", 'const update = (rows: Record<string, Row>) => ({ ...rows, ["name"]: row })'],
    [
      "unrelated entries",
      "const f = (rows: Record<string, Row>) => Other.toEntries(rows).map(([id, row]) => inspect(id, row))"
    ],
    ["inferred struct entries", "Object.entries({ count: 1 }).map(([key, value]) => inspect(key, value))"],
    [
      "an index-reading callback",
      "const f = (rows: Record<string, Row>) => Object.entries(rows).map(([id, row], i) => inspect(id, row, i))"
    ],
    ["a shadowed source", `${dictionaryUpdate}const restrict = (rows: Row) => rows\n`],
    ["a shadowed Object", `${rawOperations}const custom = ({ Object }: Env) => Object\n`],
    ["an unrelated Array namespace", Str.replace('"effect/Array"', '"local-array"')(rawOperations)],
    ["a shadowed Array namespace", `${rawOperations}const custom = (A: unknown) => A\n`],
    ["a shadowed Record type", `type Record<K, V> = ReadonlyArray<V>\n${dictionaryUpdate}`],
    ["a shadowed Effect record namespace", `${rawOperations}const custom = (Rec: unknown) => Rec\n`],
    ["a different Record namespace", Str.replace('"effect/Record"', '"local-record"')(rawOperations)],
    ["a comment", `/** \n${dictionaryUpdate} */`],
    ["a string fixture", `const example = \`${dictionaryUpdate}\`\n`],
    ["an incomplete edit", `${dictionaryUpdate}const broken =`],
    [
      "the migrated calls",
      `import * as R from "effect/Record"
      const update = (rows: R.ReadonlyRecord<string, Row>) => R.set(rows, nextKey(), nextRow())
      const visit = (rows: R.ReadonlyRecord<string, Row>) => R.collect(rows, (id, row) => visitRow(id, row))
      const snapshot = (rows: R.ReadonlyRecord<string, Row>) => R.toEntries(rows)
    `
    ],
    ["a key count", "const count = (rows: Record<string, Row>) => Object.keys(rows).length"],
    ["a vendored header", `// Vendored from beep-effect abc\n${dictionaryUpdate}`]
  ])("stays quiet for %s", (_, source) => {
    expect(recordIdiomHints({ file: "rows.ts", source })).toEqual([])
  })

  it.each([
    "packages/foundation/ui-system/ui/src/components/button.tsx",
    "packages/catalog/generated/rows.ts",
    "packages/catalog/Generated.data.ts",
    "packages/catalog/vendor/rows.ts",
    "packages/catalog/rows.d.ts",
    "packages/catalog/rows.js"
  ])("skips %s", (file) => {
    expect(recordIdiomHints({ file, source: dictionaryUpdate })).toEqual([])
  })
})

layer(NodeServices.layer.pipe(Layer.provideMerge(Digest.layerWebCrypto)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "includes Record advice in the edit hook output",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | RepoError,
      NodeServices.NodeServices | Scope.Scope | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const edited = yield* sourceFile("Operations.ts", rawOperations)
      yield* fs.writeFileString(path.join(edited.root, "package.json"), '{"workspaces":["packages/*"]}')
      const read = idiomHints(edited).pipe(within(Repo.layer({ cwd: edited.root })))
      const hint = yield* read
      expect(hint).toContain("Consider R.collect")
      yield* fs.writeFileString(edited.file, "export const rename = (r: Row) => ({ ...r, name: 'a' })\n")
      const silence = yield* read
      expect(silence).toBe("")
    })
  )
})
