import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import type { Scope } from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import type { RepoError } from "../src/Cli.errors.ts"
import { CheckFailed } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { schemaIdiomsCommand } from "../src/commands/SchemaIdioms/SchemaIdioms.command.ts"
import { SCHEMA_INDEX_DIRECTORY } from "../src/commands/SchemaIdioms/SchemaIdiomsRender.rules.ts"
import { consoleMark, printedSince } from "./support/console.ts"
import { json } from "./support/tree.ts"

const TestLayer = Layer.merge(TestConsole.layer, NodeServices.layer).pipe(Layer.provideMerge(Digest.layerWebCrypto))

const runSchemaIdioms = Command.runWith(schemaIdiomsCommand, { version: "0.0.0" })

const runIn: {
  (
    args: ReadonlyArray<string>
  ): (
    root: string
  ) => Effect.Effect<void, RepoError | CliError.CliError | CheckFailed, Digest.Digest | Command.Environment>
  (
    root: string,
    args: ReadonlyArray<string>
  ): Effect.Effect<void, RepoError | CliError.CliError | CheckFailed, Digest.Digest | Command.Environment>
} = dual(
  2,
  (
    root: string,
    args: ReadonlyArray<string>
  ): Effect.Effect<void, RepoError | CliError.CliError | CheckFailed, Digest.Digest | Command.Environment> =>
    Layer.build(Repo.layer({ cwd: root })).pipe(
      Effect.flatMap((context) => Effect.provideContext(runSchemaIdioms(args), context)),
      Effect.scoped
    )
)

const run: {
  (
    args: ReadonlyArray<string>
  ): (
    root: string
  ) => Effect.Effect<string, RepoError | CliError.CliError | CheckFailed, Digest.Digest | Command.Environment>
  (
    root: string,
    args: ReadonlyArray<string>
  ): Effect.Effect<string, RepoError | CliError.CliError | CheckFailed, Digest.Digest | Command.Environment>
} = dual(
  2,
  Effect.fn(function* (
    root: string,
    args: ReadonlyArray<string>
  ): Effect.fn.Return<string, RepoError | CliError.CliError | CheckFailed, Digest.Digest | Command.Environment> {
    const mark = yield* consoleMark
    yield* runIn(root, args)
    return yield* printedSince(mark)
  })
)

const runFailing: {
  (args: ReadonlyArray<string>): (root: string) => Effect.Effect<string, never, Digest.Digest | Command.Environment>
  (root: string, args: ReadonlyArray<string>): Effect.Effect<string, never, Digest.Digest | Command.Environment>
} = dual(
  2,
  Effect.fn(function* (
    root: string,
    args: ReadonlyArray<string>
  ): Effect.fn.Return<string, never, Digest.Digest | Command.Environment> {
    const mark = yield* consoleMark
    const result = yield* Effect.result(runIn(root, args))
    assertFailure(result, CheckFailed.make({}))
    return yield* printedSince(mark)
  })
)

const fixtureRepository = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const context = yield* Layer.build(Repo.layer())
  const repo = Context.get(context, Repo)
  yield* fs.writeFileString(path.join(root, "package.json"), json({ name: "root", workspaces: ["packages/*"] }))
  yield* fs.makeDirectory(path.join(root, "node_modules"), { recursive: true })
  yield* fs.symlink(path.join(repo.root, "node_modules", "effect"), path.join(root, "node_modules", "effect"))
  return root
})

layer(TestLayer, { timeout: "180 seconds" })((it) => {
  it.effect(
    "summarises, writes, checks and looks up the index of the installed effect",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError | CliError.CliError | CheckFailed,
      Scope | Digest.Digest | Command.Environment
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fixtureRepository
      const summary = yield* run(root, ["index"])
      expect(Str.split(summary, "\n")).toHaveLength(8)
      expect(summary).toMatch(/^wire-string\.md: \d+ entries$/m)
      const firstWrite = yield* run(root, ["index", "--write"])
      expect(firstWrite).toContain(`missing: ${SCHEMA_INDEX_DIRECTORY}/README.md`)
      expect(firstWrite).toContain("schema-idioms index: wrote 9 file(s).")
      const secondWrite = yield* run(root, ["index", "--write"])
      const check = yield* run(root, ["index", "--check"])
      expect([secondWrite, check]).toEqual(["schema-idioms index: already current.", "schema-idioms index: current."])
      const lookup = yield* run(root, ["lookup", "number"])
      expect(lookup).toMatch(/^# effect\/Schema index: number on the wire/)
      expect(lookup).toContain("- S.DurationFromMillis")
      const directory = path.join(root, SCHEMA_INDEX_DIRECTORY)
      yield* fs.writeFileString(path.join(directory, "wire-date.md"), "# edited by hand\n")
      yield* fs.writeFileString(path.join(directory, "stale.md"), "# stale\n")
      const failedCheck = yield* runFailing(root, ["index", "--check"])
      expect(failedCheck).toBe(
        A.join(
          [
            `extra: ${SCHEMA_INDEX_DIRECTORY}/stale.md`,
            `changed: ${SCHEMA_INDEX_DIRECTORY}/wire-date.md`,
            "beep schema-idioms index --check: the committed index differs from the installed effect; run bun run beep schema-idioms index --write"
          ],
          "\n"
        )
      )
    })
  )

  it.effect(
    "refuses --write with --check, hints a file, skips a test file and prints usage for the bare group",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | PlatformError | CliError.CliError | CheckFailed,
      Scope | Digest.Digest | Command.Environment
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fixtureRepository
      const refused = yield* runFailing(root, ["index", "--write", "--check"])
      expect(refused).toBe("beep schema-idioms index: pass --write or --check, not both.")
      yield* fs.writeFileString(
        path.join(root, "Wire.ts"),
        'import * as S from "effect/Schema";\nexport const W = S.Struct({ port: S.Int });\n'
      )
      const hinted = yield* run(root, ["hint", "Wire.ts"])
      expect(hinted).toContain("L2 port: the name reads as a port")
      yield* fs.writeFileString(
        path.join(root, "Wire.ts"),
        'import * as S from "effect/Schema";\nexport const W = S.Struct({ port: S.Port });\n'
      )
      const quiet = yield* run(root, ["hint", "Wire.ts"])
      expect(quiet).toBe("[schema-idiom] No hints.")
      yield* fs.writeFileString(
        path.join(root, "Wire.test.ts"),
        'import * as S from "effect/Schema";\nexport const W = S.Struct({ port: S.Int });\n'
      )
      const skipped = yield* run(root, ["hint", "Wire.test.ts"])
      expect(skipped).toBe("[schema-idiom] Not scanned: test, generated, declaration or non-TypeScript path.")
      const usage = yield* run(root, [])
      expect(usage).toContain("effect/Schema idiom commands:")
      expect(usage).toContain("- bun run beep schema-idioms hint <file>")
    })
  )
})
