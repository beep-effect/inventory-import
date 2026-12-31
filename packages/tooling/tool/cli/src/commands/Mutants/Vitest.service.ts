/**
 * Vitest, as the mutants' runner starts it: in one copy of a package, on some of its test files, with its JSON
 * reporter, under a time limit. The runner reads what it wrote and nothing else, so a test can stand in for it with a
 * report of its own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { Seconds } from "../../internal/time.ts"
import { suiteFailures } from "./JUnit.rules.ts"
import { SuiteFailure, VitestReport } from "./Mutants.schema.ts"

/**
 * Where vitest is, from the root: the repository's own, which `bun install` puts there.
 *
 * @category constants
 */
export const vitestEntry = "node_modules/vitest/vitest.mjs"

/** One run of vitest in a copy. */
class VitestRun extends S.Opaque<VitestRun, { readonly brand: unique symbol }>()(
  S.Struct({
    copy: S.String.pipe(S.annotateKey({ description: "The copy's absolute folder, used as Vitest's root" })),
    files: S.Array(S.String).pipe(S.annotateKey({ description: "Test files relative to the copy" })),
    nice: S.Int.pipe(S.annotateKey({ description: "Niceness, or zero for the default" })),
    limit: Seconds.pipe(S.annotateKey({ description: "Seconds before the run is stopped" })),
    config: S.String.pipe(
      S.annotateKey({ description: "A configuration file to run with, absolute; the copy's own when none" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeed(O.none<string>()))
    )
  }).pipe($I.annotate("VitestRun", { description: "The tests and settings of a run in a copy" }))
) {}

const runEvidence = {
  report: S.Option(VitestReport).pipe(S.annotateKey({ description: "The report, when Vitest wrote one" })),
  failures: S.Array(SuiteFailure).pipe(
    S.annotateKey({ description: "What failed by the JUnit report, each file by its absolute path; none without one" }),
    S.withConstructorDefault(Effect.succeed([]))
  ),
  tail: S.String.pipe(S.annotateKey({ description: "The last characters Vitest printed" }))
}

const VitestAnswer = S.TaggedUnion({
  Stopped: runEvidence,
  Completed: {
    ...runEvidence,
    exit: S.Int.pipe(S.annotateKey({ description: "The exit code, which can be nonzero even if all tests passed" }))
  }
}).pipe($I.annotate("VitestAnswer", { description: "Whether Vitest timed out or completed, with its evidence" }))

type VitestAnswer = typeof VitestAnswer.Type
/**
 * The tests and settings of a run in a copy
 *
 * @category models
 */
export type { VitestRun }

/**
 * Whether Vitest timed out or completed, with its evidence
 *
 * @category models
 */
export type { VitestAnswer }

/**
 * What vitest, started in a copy, does.
 *
 * @category services
 */
export interface VitestShape {
  /** Whether vitest is there to be started; its path from the root when it is not. */
  readonly missing: Effect.Effect<O.Option<string>, RepoError>
  /** Runs vitest in a copy and reads its report. */
  readonly run: (request: VitestRun) => Effect.Effect<VitestAnswer, RepoError>
}

/**
 * Vitest, started in a copy.
 *
 * @category services
 */
export class Vitest extends Context.Service<Vitest, VitestShape>()($I.id("Vitest")) {
  /**
   * The repository's vitest, started with node in the copy as its root: its own module cache there, its JSON report in
   * `result.json`, its JUnit report in `junit.xml` (the errors of set-ups, which the JSON one leaves out) and what its default reporter and the tests printed in `vitest.log`, written as they print it, all
   * beside the copy's files. A run past its limit is stopped, with every process it started (it leads a process group
   * of its own), before anything is read, and what it printed until then is kept.
   */
  static readonly Request = VitestRun
  static readonly Answer = VitestAnswer

  static readonly layer: Layer.Layer<Vitest, never, Repo> = Layer.effect(
    Vitest,
    Effect.gen(function* () {
      const repo = yield* Repo
      const entry = repo.join(repo.root, vitestEntry)

      const run: VitestShape["run"] = Effect.fn("Vitest.run")(function* (
        request: VitestRun
      ): Effect.fn.Return<VitestAnswer, RepoError> {
        const result = repo.join(request.copy, "result.json")
        const junit = repo.join(request.copy, "junit.xml")
        const args = [
          entry,
          "run",
          "--root",
          request.copy,
          ...request.files,
          ...O.match(request.config, { onNone: () => A.empty<string>(), onSome: (config) => ["--config", config] }),
          // The JSON report is what is read; the default reporter beside it prints each test file as it ends, into the
          // log, so a run stopped at its limit says which files finished and which test was still running.
          "--reporter=json",
          "--reporter=default",
          // A describe block whose set-up failed has its tests skipped in the JSON report, and no error: this one has it.
          "--reporter=junit",
          `--outputFile.json=${result}`,
          `--outputFile.junit=${junit}`,
          // Each copy keeps its own module cache: vitest clears a shared one when it sees a workspace other than the
          // one that wrote it, under the repository's own tests running beside the copies.
          `--fsModuleCachePath=${repo.join(request.copy, ".vitest-cache")}`
        ]
        const logFile = repo.join(request.copy, "vitest.log")
        const started = request.nice > 0 ? ["nice", "-n", `${request.nice}`, "node", ...args] : ["node", ...args]
        // What vitest prints goes to its log as it prints it, through the shell's redirection, and the shell becomes
        // vitest (`exec`): a run stopped at its limit keeps every line it printed, which is what says whether the
        // mutant was not held or ran out of time. Collected in memory, it would go with the stopped run.
        const answer = yield* repo
          .run("sh", ["-c", 'log="$1"; shift; exec "$@" > "$log" 2>&1', "sh", logFile, ...started], {
            cwd: request.copy
          })
          .pipe(Effect.timeoutOption(request.limit))
        const log = (yield* repo.exists(logFile)) ? yield* repo.text(logFile) : ""
        const report = (yield* repo.exists(result))
          ? yield* Effect.option(repo.json(VitestReport)(result))
          : O.none<VitestReport>()
        const written = (yield* repo.exists(junit)) ? yield* repo.text(junit) : ""
        const failures = suiteFailures(written)
        const evidence = {
          report,
          failures: A.map(failures, (each) =>
            SuiteFailure.make(Struct.assign(each, { file: repo.normalize(repo.join(request.copy, each.file)) }))
          ),
          tail: Str.slice(-400)(log)
        }
        return O.isSome(answer)
          ? VitestAnswer.cases.Completed.make({ ...evidence, exit: answer.value.code })
          : VitestAnswer.cases.Stopped.make(evidence)
      })

      const missing: VitestShape["missing"] = Effect.map(repo.exists(entry), (there) =>
        there ? O.none<string>() : O.some(vitestEntry)
      )

      return Vitest.of({ missing, run })
    })
  )
}
