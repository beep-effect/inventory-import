/**
 * Scanner ordering, shared parsing and persisted hint keys for the idiom hook.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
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
