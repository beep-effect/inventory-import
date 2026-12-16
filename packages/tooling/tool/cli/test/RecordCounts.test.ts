/**
 * The key-count law checks real Effect imports and reports only proven replacements.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { recordCounts } from "../src/commands/Laws/RecordCounts.check.ts"
import { scanRecordCounts } from "../src/commands/Laws/internal/recordCountsCode.ts"

const dependencies = new URL("../", import.meta.resolve("effect/package.json")).pathname

const withSources = Effect.fnUntraced(function* (
  entries: ReadonlyArray<readonly [string, string]>
): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "record-counts-law-" })
  yield* fs.symlink(dependencies, path.join(root, "node_modules"))
  yield* Effect.forEach(
    entries,
    Effect.fnUntraced(function* ([file, source]: readonly [string, string]): Effect.fn.Return<
      void,
      PlatformError.PlatformError
    > {
      const target = path.join(root, file)
      yield* fs.makeDirectory(path.dirname(target), { recursive: true })
      yield* fs.writeFileString(target, source)
    }),
    { concurrency: 1, discard: true }
  )
  return root
})

const imported = [
  'import * as Records from "effect/Record"',
  'import * as Arrays from "effect/Array"',
  'import * as Fn from "effect/Function"',
  'import { pipe as through } from "effect/Function"',
  'import { keys as ownKeys } from "effect/Record"',
  'import { length as count } from "effect/Array"',
  "declare const renamed: Readonly<Record<string, number>>"
]

const run = (input: { readonly root: string; readonly files: ReadonlyArray<string> }) =>
  scanRecordCounts({ ...input, excluded: HashSet.empty() })

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))((it) => {
  it.effect(
    "reports direct and piped counts and passes after correction",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const file = "packages/example/test/Counts.ts"
      const root = yield* withSources([
        [
          file,
          A.join(
            [
              ...imported,
              "Records.keys(renamed).length",
              "Arrays.length(Records.keys(renamed))",
              "through(renamed, Records.keys, Arrays.length)",
              "Fn.pipe(Records.keys(renamed), Arrays.length)",
              "count(through(renamed, ownKeys))",
              "through(renamed, ownKeys).length",
              "through(renamed, ownKeys, count)",
              "Records.keys({ north: 1, south: 2 }).length"
            ],
            "\n"
          )
        ]
      ])
      const issues = run({ root, files: [file] })
      expect(A.map(issues, (issue) => [issue.file, issue.line])).toEqual([
        [file, 8],
        [file, 9],
        [file, 10],
        [file, 11],
        [file, 12],
        [file, 13],
        [file, 14],
        [file, 15]
      ])
      expect(issues[0]?.message).toBe("Use Records.size(renamed) from effect/Record to count keys directly.")
      expect(issues[4]?.message).toBe("Use R.size(renamed) from effect/Record to count keys directly.")
      const fs = yield* FileSystem.FileSystem
      yield* fs.writeFileString(
        `${root}/${file}`,
        A.join([...imported, "Records.size(renamed)", "Records.size({ north: 1, south: 2 })"], "\n")
      )
      expect(run({ root, files: [file] })).toEqual([])
    })
  )

  it.effect(
    "leaves existing diagnostics, writes and uncertain bindings or types alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const file = "apps/example/src/Other.ts"
      const root = yield* withSources([
        [
          file,
          A.join(
            [
              ...imported,
              'import * as A from "effect/Array"',
              "declare const unrelated: { keys(x: object): string[] }",
              "declare const unknownRecord: unknown, anyRecord: any",
              "declare const maybe: typeof renamed | undefined",
              "declare const symbols: Record<symbol, number>",
              "declare const tuple: readonly [number]",
              "declare const emptyShape: {}",
              "declare const union: { north: number } | { south: number }",
              "declare const indexed: Record<number, string>",
              "const asserted = unknownRecord as typeof renamed",
              "const getter = { get key() { return 1 } }",
              "Records.keys(renamed).length === 0",
              "Records.keys(renamed).length >= 1",
              "if (Records.keys(renamed).length) {}",
              "A.length(Records.keys(renamed)) === 0",
              "Records.keys(renamed).length = 2",
              "Records.keys(renamed).length++",
              "for (Records.keys(renamed).length of [1]) {}",
              "Records.keys(unknownRecord as typeof renamed).length",
              "Records.keys(renamed!).length",
              "Records.keys(asserted).length",
              "Records.keys(renamed).length as number",
              "Records.keys(anyRecord).length",
              "Records.keys(maybe).length",
              "Records.keys(symbols).length",
              "Records.keys(tuple).length",
              "Records.keys(emptyShape).length",
              "Records.keys(union).length",
              "Records.keys(indexed).length",
              "Records.keys?.(renamed).length",
              "Records.toEntries(getter).length",
              "Object.keys(renamed).length",
              "unrelated.keys(renamed).length",
              "Records.size(renamed) === 0",
              "through(renamed, Records.keys, (xs) => xs.slice(1), Arrays.length)",
              "function generic<T extends typeof renamed>(x: T) { return Records.keys(x).length }",
              "function shadowRecord(Records: typeof import('effect/Record')) { return Records.keys(renamed).length }",
              "function shadowArray(Arrays: typeof import('effect/Array')) { return Arrays.length(Records.keys(renamed)) }",
              "function shadowPipe(through: typeof import('effect/Function').pipe) { return through(renamed, ownKeys, count) }",
              "function shadowNamed(ownKeys: typeof import('effect/Record').keys) { return ownKeys(renamed).length }"
            ],
            "\n"
          )
        ]
      ])
      expect(run({ root, files: [file] })).toEqual([])
    })
  )

  it.effect(
    "honors the owning project's resolution and scans only selected maintained files",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const source = A.join([...imported, "Records.keys(renamed).length"], "\n")
      const root = yield* withSources([
        [
          "scratchpad/experiments/count/Count.mts",
          'import * as Records from "effect/Record"\nimport { ledger } from "@fixture/ledger"\nRecords.keys(ledger).length'
        ],
        [
          "scratchpad/tsconfig.json",
          '{"include":["experiments"],"compilerOptions":{"strict":true,"module":"esnext","moduleResolution":"bundler","paths":{"@fixture/ledger":["./ledger.ts"]}}}'
        ],
        ["scratchpad/ledger.ts", "export declare const ledger: Readonly<Record<string, number>>"],
        ["tooling/Count.cts", source],
        ["packages/example/test/Patched.ts", source],
        [
          "packages/example/tsconfig.test.json",
          '{"include":["test"],"compilerOptions":{"strict":true,"module":"esnext","moduleResolution":"bundler","paths":{"effect/Record":["./fake.ts"]}}}'
        ],
        ["packages/example/fake.ts", "export const keys = (_: object) => ['fake']"],
        ["packages/foundation/modeling/example/src/Kit.ts", source],
        [".agents/skills/example/External.ts", source],
        ["packages/example/.generated/Generated.ts", source],
        ["tooling/bootstrap.js", source]
      ])
      expect(
        A.map(
          scanRecordCounts({
            root,
            files: [
              "scratchpad/experiments/count/Count.mts",
              "tooling/Count.cts",
              "packages/example/test/Patched.ts",
              "packages/foundation/modeling/example/src/Kit.ts",
              ".agents/skills/example/External.ts",
              "packages/example/.generated/Generated.ts",
              "tooling/bootstrap.js"
            ],
            excluded: HashSet.make("packages/foundation/modeling/example/src/Kit.ts")
          }),
          (issue) => issue.file
        )
      ).toEqual(["scratchpad/experiments/count/Count.mts", "tooling/Count.cts"])
      expect(run({ root, files: ["packages/example/test/Patched.ts"] })).toEqual([])
    })
  )
  it.effect(
    "selects Git-visible files from the caller's working directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | RepoError,
      NodeServices.NodeServices | Scope.Scope | Digest.Digest
    > {
      const source = A.join([...imported, "Records.keys(renamed).length"], "\n")
      const root = yield* withSources([
        ["package.json", '{"name":"record-counts-fixture","workspaces":["packages/*"]}'],
        [".gitignore", "node_modules/\n.scratch/\n"],
        ["scratchpad/Count.ts", source],
        ["tooling/Other.ts", source],
        [".scratch/Hidden.ts", source]
      ])
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const started = yield* spawner.exitCode(ChildProcess.make("git", ["init", "--quiet"], { cwd: root }))
      expect(started).toBe(0)
      const repo = Repo.layer({ cwd: `${root}/scratchpad` })
      const selected = yield* recordCounts(["Count.ts"]).pipe(within(repo))
      expect(A.map(selected, ({ to, text }) => [to, text])).toEqual([
        ["Err", "record-counts:check FAIL  use Effect Record to count dictionary keys"],
        ["Err", "scratchpad/Count.ts:8  Use Records.size(renamed) from effect/Record to count keys directly."]
      ])
      const all = yield* recordCounts([]).pipe(within(repo))
      expect(A.map(A.drop(all, 1), ({ text }) => text)).toEqual([
        "scratchpad/Count.ts:8  Use Records.size(renamed) from effect/Record to count keys directly.",
        "tooling/Other.ts:8  Use Records.size(renamed) from effect/Record to count keys directly."
      ])
    })
  )
})
