/**
 * The three tiers of the check (goals/merge-conflicts, step 5; Benjamin, 2026-11-29: "No registry"): which package
 * tasks each runs. Every tier runs every law as well, each a task of the tooling package's `turbo.json`
 * (goals/root-scripts), read from there, so a new law is one task there and one script beside it, each on its own
 * line, and no list names it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A tier of the check: loop, ci or full
 *
 * **Details**
 *
 * A tier of the check: `loop` (`bun run check`, before every push), `ci` (`bun run beep check run --tier ci`, CI's `rest` job) or
 * `full` (`bun run check:full`, before a release).
 *
 * @category models
 */
// literal-case: typed on the command line (`beep check run --tier loop|ci|full`, the root package.json scripts)
export const CheckTier = LiteralKit(["loop", "ci", "full"]).pipe(
  $I.annotate("CheckTier", { description: "A tier of the check: loop, ci or full" }),
  withStatics((schema) => ({
    /**
     * The package tasks each tier runs, in the order turbo is given them.
     *
     * @example CheckTier.tierTasks("ci") // ["check", "lint", "test", "build"]
     */
    tierTasks: schema.match({
      loop: (): ReadonlyArray<string> => ["check", "lint", "test", "prove"],
      ci: (): ReadonlyArray<string> => ["check", "lint", "test", "build"],
      full: (): ReadonlyArray<string> => [
        "check",
        "lint",
        "test",
        "prove",
        "verify",
        "fold",
        "mutants:sample",
        "test:slow",
        "test:live",
        "reason",
        "build"
      ]
    })
  }))
)

export type CheckTier = typeof CheckTier.Type

export declare namespace CheckTier {
  /**
   * `CheckTier` encodes as `"loop"`, `"ci"`, or `"full"`.
   *
   * @category models
   */
  export type Encoded = "loop" | "ci" | "full"
}

/**
 * What the root's test, lint and build run through the check's runner
 *
 * **Details**
 *
 * `tests` is `bun run test` (`check tests`), `lint` is `bun run lint` (`check lint`) and `build` is `bun run build`
 * (`check build`). Each keeps the tasks its line gave turbo, and takes the host's widths as every run of the check's
 * runner does.
 *
 * @category models
 */
// literal-case: typed on the command line (`beep check tests|lint|build`, the root package.json's test, lint and build)
export const RootRun = LiteralKit(["tests", "lint", "build"]).pipe(
  $I.annotate("RootRun", { description: "What the root's test, lint and build run through the check's runner" }),
  withStatics((schema) => ({
    /**
     * The tasks a root line gives turbo, in the order its line gave them
     *
     * **Details**
     *
     * `tests` gives the fast tests, the models' proofs, Verify's search, the slow tests and the live test; `lint` gives
     * every package's lint and the module-cycles law; `build` gives the production build. Nothing is checked less than
     * when each line called turbo itself.
     *
     * @category getters
     */
    rootRunTasks: schema.match({
      tests: (): ReadonlyArray<string> => ["test", "prove", "verify", "test:slow", "test:live"],
      lint: (): ReadonlyArray<string> => ["lint", "@beep/repo-cli#cycles:check"],
      build: (): ReadonlyArray<string> => ["build"]
    })
  }))
)

export type RootRun = typeof RootRun.Type

export declare namespace RootRun {
  /**
   * `RootRun` as it is written.
   *
   * @category models
   */
  export type Encoded = "tests" | "lint" | "build"
}

/**
 * The tasks `check proofs` gives turbo: the models' proofs, Verify's search, the fold and a sample of the mutants, as
 * `bun run beep check proofs` ran them; with `--nightly`, the walks and every mutant too, nothing replayed, as
 * `bun run beep check proofs --nightly` ran them.
 *
 * **Example** (Selecting the proof tasks for a short run)
 *
 * ```ts
 * import { proofsTasks } from "./CheckTier.schema.ts"
 *
 * proofsTasks(false) // => ["prove", "verify", "fold", "mutants:sample"]
 * ```
 *
 * @category getters
 */
export const proofsTasks = (nightly: boolean): ReadonlyArray<string> =>
  nightly ? ["prove", "verify", "fold", "explore", "mutants", "--force"] : ["prove", "verify", "fold", "mutants:sample"]
