/**
 * The ontology's CLI run through its command line (`Command.runWith` on the root command, read through
 * `TestConsole`), for the cases step 5's old-against-new proof compared (goals/commands-only/PLAN.md, "Step 5, as
 * built"): `write` says one line for each generated file and writes the bytes that are committed, and `reason` with
 * neither `HOME` nor `XDG_CACHE_HOME` says it stopped and fails with `GateFailed`, which the CLI's ending turns into
 * exit 1 with nothing more said. `write`'s files are kept by a stand-in file system, so the package is never written;
 * `reason` stops before any Java is asked, so none is needed. A passing `reason` needs Java 17 and the pinned ROBOT,
 * and is the package's `reason` task in `bun run check:full`, not a test.
 *
 * @packageDocumentation
 */

import * as BunServices from "@effect/platform-bun/BunServices"
import { expect, layer } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import type * as Terminal from "effect/Terminal"
import * as Command from "effect/cli/Command"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestConsole from "effect/testing/TestConsole"

import { vocabulary } from "@inventory/kernel/Terms"

import { endingText } from "../src/Ending.rules.ts"
import type { JarNotFetched, RobotRequest, RobotResult, WorkFileNotWritten } from "../src/Reason.service.ts"
import { GateFailed, Machine } from "../src/Reason.service.ts"
import { rootCommand } from "../src/Root.command.ts"
import { runReason } from "../src/commands/Reason.command.ts"

const ontology = Command.runWith(rootCommand, { version: "0.0.0" })

/** What the CLI runs with, on Bun's services. */
type Services =
  | FileSystem.FileSystem
  | Path.Path
  | Terminal.Terminal
  | ChildProcessSpawner.ChildProcessSpawner
  | Stdio.Stdio

/** A file the stand-in file system was asked to write. */
interface Written {
  readonly path: string
  readonly text: string
}

/** How a run ended, and its lines on standard output and on standard error: only that run's, though the console is shared. */
const ran = Effect.fn("OntologyCommandsTest.ran")(function* <E, R>(
  run: Effect.Effect<void, E, R>
): Effect.fn.Return<
  {
    readonly ended: Result.Result<void, E>
    readonly out: ReadonlyArray<string>
    readonly err: ReadonlyArray<string>
  },
  never,
  R
> {
  const outBefore = yield* TestConsole.logLines
  const errBefore = yield* TestConsole.errorLines
  const ended = yield* Effect.result(run)
  const out = yield* TestConsole.logLines
  const err = yield* TestConsole.errorLines
  return {
    ended,
    out: A.map(A.drop(out, A.length(outBefore)), String),
    err: A.map(A.drop(err, A.length(errBefore)), String)
  }
})

/** The package's folder, where `write` puts its files. */
const packageFolder = new URL("../", import.meta.url).pathname

layer(BunServices.layer, { timeout: "60 seconds" })("the ontology's CLI", (it) => {
  it.effect(
    "definitions prints canonical text for all four entry kinds and excludes scheme-local concepts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Services> {
      const { ended, out, err } = yield* ran(ontology(["definitions"]))
      assertSuccess(ended, undefined)
      expect(err).toEqual([])
      const definitions = yield* S.decodeEffect(S.fromJsonString(S.Record(S.String, S.String)))(A.join(out, "\n"))
      expect(definitions.Member).toBe(vocabulary.classes.Member.definition)
      expect(definitions.membershipOf).toBe(vocabulary.objectProperties.membershipOf.definition)
      expect(definitions.action).toBe(vocabulary.datatypeProperties.action.definition)
      expect(definitions.MemberRoleScheme).toBe(vocabulary.schemes.MemberRoleScheme.definition)
      expect(definitions.viewer).toBeUndefined()
      expect(definitions.member).toBeUndefined()
    })
  )

  it.effect(
    "write says a line for each of the three files and writes what is committed, byte for byte",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Services> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const written = MutableRef.make(A.empty<Written>())
      const writeFileString: FileSystem.FileSystem["writeFileString"] = (file, text) =>
        Effect.sync(() => MutableRef.update(written, A.append({ path: file, text })))
      const keeping = FileSystem.FileSystem.of({ ...fs, writeFileString })
      const { ended, out, err } = yield* ran(
        ontology(["write"]).pipe(Effect.provideService(FileSystem.FileSystem, keeping))
      )
      const files = MutableRef.get(written)
      expect(Result.isSuccess(ended)).toBe(true)
      expect(err).toEqual([])
      expect(A.map(files, (file) => path.relative(packageFolder, file.path))).toEqual([
        "generated/inventory.owl.ttl",
        "generated/inventory.skos.ttl",
        "generated/fixtures/CQ-P06.graph.ttl"
      ])
      expect(A.map(out, (line) => Str.replace(/: \d+ triples$/, ": N triples")(String(line)))).toEqual([
        "wrote packages/ontology/generated/inventory.owl.ttl: N triples",
        "wrote packages/ontology/generated/inventory.skos.ttl: N triples",
        "wrote packages/ontology/generated/fixtures/CQ-P06.graph.ttl: N triples"
      ])
      const committed = yield* Effect.forEach(files, (file) => fs.readFileString(file.path), { concurrency: 1 })
      expect(A.map(files, (file) => file.text)).toEqual(committed)
    })
  )

  it.effect(
    "reason with neither HOME nor XDG_CACHE_HOME refuses, naming the settings to set, and fails with GateFailed: exit 1",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Services> {
      const { ended, out, err } = yield* ran(
        ontology(["reason"]).pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({})))
      )
      assertFailure(ended, GateFailed.make({ gate: "reason" }))
      expect(out).toEqual([])
      expect(err).toEqual([
        "reason FAIL  gate 9, the reasoner:\nThe reasoner's jar is kept under the cache folder, and neither XDG_CACHE_HOME nor HOME is set. Set one of them and run again."
      ])
      // The CLI's ending adds nothing to a gate's own lines.
      assertNone(GateFailed.make({ gate: "reason" }).pipe(Cause.fail, endingText))
    })
  )

  it.effect(
    "reason lets a crash of the machine reach the CLI's ending whole: its defect, its message and its stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Services> {
      const crash = new Error("synthetic reasoner crash")
      const crashing = Machine.of({
        javas: Effect.die(crash),
        jar: Effect.die(crash),
        fetch: Effect.fnUntraced(function* (_url: string): Effect.fn.Return<void, JarNotFetched> {
          return yield* Effect.die(crash)
        }),
        robot: Effect.fnUntraced(function* (_input: RobotRequest): Effect.fn.Return<RobotResult, WorkFileNotWritten> {
          return yield* Effect.die(crash)
        })
      })
      const errBefore = yield* TestConsole.errorLines
      const exit = yield* Effect.exit(runReason().pipe(Effect.provideService(Machine, crashing)))
      const errAfter = yield* TestConsole.errorLines
      // No line of the gate's own: the defect is not flattened into one, and not taken for a refusal.
      expect(A.length(errAfter)).toBe(A.length(errBefore))
      const ending = Exit.match(exit, { onSuccess: () => O.none<string>(), onFailure: endingText })
      expect(O.map(ending, Str.includes("synthetic reasoner crash"))).toEqual(O.some(true))
      // The stack is kept: the frame that made the error is in the text the CLI prints.
      expect(O.map(ending, Str.includes("Commands.test.ts"))).toEqual(O.some(true))
    })
  )
})
