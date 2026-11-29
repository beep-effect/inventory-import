/**
 * The Effect module index commands against a temporary repository with the installed packages.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import { CheckFailed } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { effectIdiomsCommand } from "../src/commands/EffectIdioms/EffectIdioms.command.ts"
import { EffectNeed } from "../src/commands/EffectIdioms/EffectIdioms.schema.ts"
import { EFFECT_MODULE_INDEX_DIRECTORY } from "../src/commands/EffectIdioms/EffectIdiomsRender.rules.ts"
import { json } from "./support/tree.ts"
const TestLayer = Layer.merge(TestConsole.layer, NodeServices.layer).pipe(Layer.provideMerge(Digest.layerWebCrypto))
const runEffectIdioms = Command.runWith(effectIdiomsCommand, { version: "0.0.0" })

const runIn = (root: string, args: ReadonlyArray<string>) =>
  Layer.build(Repo.layer({ cwd: root })).pipe(
    Effect.flatMap((context) => Effect.provideContext(runEffectIdioms(args), context)),
    Effect.scoped
  )

const consoleMark = Effect.all(
  [Effect.map(TestConsole.logLines, A.length), Effect.map(TestConsole.errorLines, A.length)],
  { concurrency: 1 }
)

const printedSince = Effect.fn("EffectIdiomsTest.printedSince")(function* ([logMark, errorMark]: readonly [
  number,
  number
]): Effect.fn.Return<string> {
  const logs = yield* TestConsole.logLines
  const errors = yield* TestConsole.errorLines
  return A.join(A.map(A.appendAll(A.drop(logs, logMark), A.drop(errors, errorMark)), String), "\n")
})

const capture: {
  (reportFailure: boolean): (self: ReturnType<typeof runIn>) => Effect.Effect<string, RunError, RunServices>
  (self: ReturnType<typeof runIn>, reportFailure: boolean): Effect.Effect<string, RunError, RunServices>
} = dual(
  2,
  Effect.fn("EffectIdiomsTest.capture")(function* (
    self: ReturnType<typeof runIn>,
    reportFailure: boolean
  ): Effect.fn.Return<string, RunError, RunServices> {
    const mark = yield* consoleMark
    if (reportFailure) {
      const result = yield* Effect.result(self)
      assertFailure(result, CheckFailed.make({}))
    } else {
      yield* self
    }
    return yield* printedSince(mark)
  })
)

type RunError = Effect.Error<ReturnType<typeof runIn>>
type RunServices = Effect.Services<ReturnType<typeof runIn>>
const run = (root: string, args: ReadonlyArray<string>) => capture(runIn(root, args), false)
const runFailing = (root: string, args: ReadonlyArray<string>) => capture(runIn(root, args), true)

const fixtureRepository = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const context = yield* Layer.build(Repo.layer())
  const { root: repoRoot } = Context.get(context, Repo)
  yield* fs.writeFileString(path.join(root, "package.json"), json({ name: "root", workspaces: ["packages/*"] }))

  yield* fs.makeDirectory(path.join(root, "node_modules"), { recursive: true })
  yield* fs.symlink(path.join(repoRoot, "node_modules", "effect"), path.join(root, "node_modules", "effect"))
  yield* fs.symlink(path.join(repoRoot, "node_modules", "@effect"), path.join(root, "node_modules", "@effect"))
  return root
})

layer(TestLayer, { timeout: "180 seconds" })((it) => {
  it.effect("summarises, writes, checks and looks up the module index of the installed packages", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fixtureRepository
      const summary = yield* run(root, ["index"])
      expect(Str.split(summary, "\n")).toHaveLength(A.length(EffectNeed.literals))
      expect(summary).toMatch(/^resilience\.md: \d+ modules$/m)
      const firstWrite = yield* run(root, ["index", "--write"])
      expect(firstWrite).toContain(`missing: ${EFFECT_MODULE_INDEX_DIRECTORY}/README.md`)
      expect(firstWrite).toContain("effect-idioms index: wrote 23 file(s).")
      const secondWrite = yield* run(root, ["index", "--write"])
      const check = yield* run(root, ["index", "--check"])
      expect([secondWrite, check]).toEqual(["effect-idioms index: already current.", "effect-idioms index: current."])
      const lookup = yield* run(root, ["lookup", "resilience"])
      expect(lookup).toMatch(/^# Effect module index: resilience/)
      expect(lookup).toContain("| `effect/Schedule` |")
      const directory = path.join(root, EFFECT_MODULE_INDEX_DIRECTORY)
      yield* fs.writeFileString(path.join(directory, "time.md"), "# edited by hand\n")
      yield* fs.writeFileString(path.join(directory, "stale.md"), "# stale\n")
      const failedCheck = yield* runFailing(root, ["index", "--check"])
      expect(failedCheck).toBe(
        A.join(
          [
            `extra: ${EFFECT_MODULE_INDEX_DIRECTORY}/stale.md`,
            `changed: ${EFFECT_MODULE_INDEX_DIRECTORY}/time.md`,
            "beep effect-idioms index --check: the committed module index differs from the installed Effect packages; run bun run beep effect-idioms index --write"
          ],
          "\n"
        )
      )
    })
  )

  it.effect("refuses --write with --check, lists the valid needs for an unknown one and prints usage", () =>
    Effect.gen(function* () {
      const root = yield* fixtureRepository
      const refused = yield* runFailing(root, ["index", "--write", "--check"])
      expect(refused).toBe("beep effect-idioms index: pass --write or --check, not both.")
      const mark = yield* consoleMark
      const unknown = yield* Effect.result(runIn(root, ["lookup", "telepathy"]))
      expect(Result.isFailure(unknown)).toBe(true)
      const unknownOutput = yield* printedSince(mark)
      expect(A.every(EffectNeed.literals, (need) => pipe(unknownOutput, Str.includes(need)))).toBe(true)
      const usage = yield* run(root, [])
      expect(usage).toContain("Effect module index commands:")
      expect(usage).toContain(`- bun run beep effect-idioms lookup <${A.join(EffectNeed.literals, "|")}>`)
    })
  )
})
