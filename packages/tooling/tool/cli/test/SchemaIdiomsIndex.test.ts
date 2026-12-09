import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type { Scope } from "effect/Scope"
import * as SemVer from "effect/SemVer"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { IdiomIndexDrift } from "../src/commands/IdiomIndex/IdiomIndex.schema.ts"
import { IdiomIndexDriftChange, IdiomIndexFile } from "../src/commands/IdiomIndex/IdiomIndex.schema.ts"
import type { SchemaIndex } from "../src/commands/SchemaIdioms/SchemaIdioms.schema.ts"
import { SchemaIndexEntry } from "../src/commands/SchemaIdioms/SchemaIdioms.schema.ts"
import {
  diffSchemaIndexFiles,
  hintSchemaIdiomsFile,
  readSchemaIndexSlice,
  writeSchemaIndexFiles
} from "../src/commands/SchemaIdioms/SchemaIdioms.task.ts"
import {
  SCHEMA_INDEX_DIRECTORY,
  renderSchemaIndexFiles
} from "../src/commands/SchemaIdioms/SchemaIdiomsRender.rules.ts"
import {
  extractSchemaIndex,
  jsDocSummary,
  normalizeTypeText
} from "../src/commands/SchemaIdioms/SchemaIndexExtract.task.ts"
import { stubEffectManifest, writeStubEffect } from "./support/schemaStub.ts"

const entryView = (entry: SchemaIndexEntry): string =>
  SchemaIndexEntry.match(entry, {
    Codec: (codec) => `codec ${codec.name} ${codec.decoded} <- ${codec.encoded}`,
    Check: (check) => `check ${check.name} on ${check.input}`,
    Combinator: (combinator) => `combinator ${combinator.name}`
  })

const failureMessage = <A, R>(effect: Effect.Effect<A, { readonly message: string }, R>) =>
  effect.pipe(
    Effect.flip,
    Effect.map((error) => error.message)
  )

const driftView = (drift: IdiomIndexDrift): string =>
  `${drift.file} ${IdiomIndexDriftChange.idiomIndexDriftWords(drift.change)}`

describe("schema index text helpers", () => {
  it("shortens imported qualifiers and whitespace", () => {
    expect(normalizeTypeText('import("/x/node_modules/effect/dist/DateTime").Utc')).toBe("DateTime.Utc")
    expect(normalizeTypeText('import("effect/Duration.js").Duration')).toBe("Duration.Duration")
    expect(normalizeTypeText("  {\n  readonly a: string;\n}  ")).toBe("{ readonly a: string; }")
  })

  it("reads the first sentence of the first prose paragraph", () => {
    assertSome(jsDocSummary("Decodes a {@link Duration}. More text.\n\n**Details**\n\nIgnored."), "Decodes a Duration.")
    assertSome(jsDocSummary("**Example** (Title)\n\nUses {@linkcode Schema | the schema} here"), "Uses Schema here")
    assertNone(jsDocSummary("**Details**\n\n"))
  })
})

layer(Repo.layer().pipe(Layer.provideMerge(NodeServices.layer), Layer.provide(Digest.layerWebCrypto)), {
  timeout: "120 seconds"
})((it) => {
  it.effect(
    "indexes the installed effect with the type checker and matches the committed index",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem | Path.Path> {
      const repoRoot = (yield* Repo).root
      const index = yield* extractSchemaIndex(repoRoot)
      const views = A.map(index.entries, entryView)
      expect(SemVer.format(index.effectVersion)).toMatch(/^\d+\.\d+\.\d+/)
      expect(views).toContain("codec DurationFromMillis Duration.Duration <- number")
      expect(views).toContain("codec String string <- string")
      expect(views).toContain("check isMinLength on { readonly length: number; }")
      expect(views).toContain("combinator Struct")
      expect(A.some(index.getters, (getter) => getter.module === "SchemaTransformation")).toBe(true)
      const drift = yield* diffSchemaIndexFiles(repoRoot, renderSchemaIndexFiles(index))
      expect(A.map(drift, driftView)).toEqual([])
    })
  )

  it.effect(
    "indexes a stub effect and reads its source docs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      yield* writeStubEffect(root, true)
      const index = yield* extractSchemaIndex(root)
      expect(SemVer.format(index.effectVersion)).toBe("0.0.0-stub")
      expect(A.map(index.entries, entryView)).toEqual([
        "combinator Klass",
        "codec NumberFromString number <- string",
        "codec String string <- string",
        "combinator Struct",
        "combinator annotations",
        "check isMinLength on string"
      ])
      const byName = (name: string) => O.getOrThrow(A.findFirst(index.entries, (entry) => entry.name === name))
      assertSome(byName("String").summary, "Decodes a String value.")
      assertSome(byName("String").category, "schemas")
      assertSome(byName("NumberFromString").summary, "Parses a number from a string")
      assertNone(byName("NumberFromString").category)
      assertSome(byName("isMinLength").summary, "First overload.")
      assertSome(byName("isMinLength").category, "checks")
      assertNone(byName("Klass").summary)
      assertNone(byName("Struct").summary)
      expect(A.map(index.getters, (getter) => [getter.module, getter.name, getter.summary, getter.category])).toEqual([
        ["SchemaGetter", "Model", O.none(), O.none()],
        ["SchemaGetter", "trim", O.some("Trims a string."), O.some("transforming")],
        ["SchemaTransformation", "durationFromMillis", O.none(), O.none()]
      ])
    })
  )

  it.effect(
    "names what is missing when effect cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | SchemaIndex,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const empty = yield* fs.makeTempDirectoryScoped()
      const noVersion = yield* failureMessage(extractSchemaIndex(empty))
      expect(noVersion).toMatch(/^could not read the effect version: /)
      const manifestOnly = yield* fs.makeTempDirectoryScoped()
      yield* fs.makeDirectory(path.join(manifestOnly, "node_modules", "effect"), { recursive: true })
      yield* fs.writeFileString(path.join(manifestOnly, "node_modules", "effect", "package.json"), stubEffectManifest)
      const unresolved = yield* failureMessage(extractSchemaIndex(manifestOnly))
      expect(unresolved).toBe("could not resolve effect/Schema from the repository root; is effect installed?")
      const noSources = yield* fs.makeTempDirectoryScoped()
      yield* writeStubEffect(noSources, false)
      const unreadSources = yield* failureMessage(extractSchemaIndex(noSources))
      expect(unreadSources).toMatch(/^could not read effect\/src\/Schema\.ts: /)
    })
  )

  it.effect(
    "writes missing and changed slices, removes extra ones, then reports none",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const directory = path.join(root, SCHEMA_INDEX_DIRECTORY)
      const files = [
        IdiomIndexFile.make({ file: "a.md", entries: 1, content: "# a\n" }),
        IdiomIndexFile.make({ file: "b.md", entries: 1, content: "# b\n" }),
        IdiomIndexFile.make({ file: "c.md", entries: 1, content: "# c\n" })
      ]
      const absent = yield* diffSchemaIndexFiles(root, files)
      expect(A.map(absent, driftView)).toEqual(["a.md missing", "b.md missing", "c.md missing"])
      yield* fs.makeDirectory(directory, { recursive: true })
      yield* fs.writeFileString(path.join(directory, "b.md"), "# old b\n")
      yield* fs.writeFileString(path.join(directory, "c.md"), "# c\n")
      yield* fs.writeFileString(path.join(directory, "z.md"), "# stale\n")
      yield* fs.writeFileString(path.join(directory, "notes.txt"), "kept\n")
      const written = yield* writeSchemaIndexFiles(root, files)
      expect(A.map(written, driftView)).toEqual(["a.md missing", "b.md changed", "z.md extra"])
      const rewritten = yield* fs.readFileString(path.join(directory, "b.md"))
      const extraLeft = yield* fs.exists(path.join(directory, "z.md"))
      const otherKept = yield* fs.exists(path.join(directory, "notes.txt"))
      const after = yield* diffSchemaIndexFiles(root, files)
      expect([rewritten, extraLeft, otherKept, after]).toEqual(["# b\n", false, true, []])
    })
  )

  it.effect(
    "reads a lookup slice and names the regenerate command when it is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | RepoError | PlatformError.PlatformError,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const missing = yield* failureMessage(readSchemaIndexSlice(root, "number"))
      expect(
        Str.startsWith(
          `could not read ${SCHEMA_INDEX_DIRECTORY}/wire-number.md; run bun run beep schema-idioms index --write: `
        )(missing)
      ).toBe(true)
      yield* writeSchemaIndexFiles(root, [
        IdiomIndexFile.make({ file: "wire-number.md", entries: 0, content: "# n\n" })
      ])
      const slice = yield* readSchemaIndexSlice(root, "number")
      expect(slice).toBe("# n\n")
    })
  )

  it.effect(
    "hints a file on disk and fails on a missing one",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError.PlatformError | O.Option<string>,
      Scope | Repo | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const file = path.join(root, "Wire.ts")
      yield* fs.writeFileString(
        file,
        'import * as S from "effect/Schema";\nexport const W = S.Struct({ port: S.Int });\n'
      )
      const message = yield* hintSchemaIdiomsFile(file)
      expect(O.getOrThrow(message)).toContain("L2 port: the name reads as a port")
      yield* fs.writeFileString(
        file,
        'import * as S from "effect/Schema";\nexport const W = S.Struct({ port: S.Port });\n'
      )
      const none = yield* hintSchemaIdiomsFile(file)
      assertNone(none)
      const missing = yield* failureMessage(hintSchemaIdiomsFile(path.join(root, "Missing.ts")))
      expect(missing).toMatch(/^could not read .*Missing\.ts: /)
    })
  )
})
