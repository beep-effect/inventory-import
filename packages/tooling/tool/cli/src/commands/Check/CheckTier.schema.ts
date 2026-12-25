/**
 * Defines the package tasks selected by each check tier. Every tier also runs the repository laws discovered
 * from the Turbo task definitions; adding a law there makes it available to every tier.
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
 * A tier of the check: `loop` (`bun run check`, before every push), `ci` (`bun run beep check run --tier ci`, the CI
 * tier's package tasks and every root law; `bun run beep check packages` runs its package tasks alone) or `full`
 * (`bun run check:full`, before a release).
 *
 * @see {@link CheckTier.Encoded} for the input alternatives including `"loop"` and `"ci"`
 * @category models
 */
// literal-case: typed on the command line (`beep check run --tier loop|ci|full`, the root package.json scripts)
export const CheckTier = LiteralKit(["loop", "ci", "full"]).pipe(
  $I.annotate("CheckTier", { description: "A tier of the check: loop, ci or full" }),
  withStatics((schema) => ({
    /**
     * The package tasks each tier runs, in the order turbo is given them.
     *
     * **Example** (Tasks the ci tier gives turbo)
     *
     * ```ts
     * import { CheckTier } from "./CheckTier.schema.ts"
     *
     * CheckTier.tierTasks("ci")
     * // => ["check", "lint", "test", "build"]
     * ```
     */
    tierTasks: schema.match({
      loop: (): ReadonlyArray<string> => ["check", "lint", "test", "test:second", "test:third", "prove"],
      ci: (): ReadonlyArray<string> => ["check", "lint", "test", "build"],
      full: (): ReadonlyArray<string> => [
        "check",
        "lint",
        "test",
        "test:second",
        "test:third",
        "prove",
        "verify",
        "fold",
        "fold:second",
        "mutants:sample",
        "test:slow",
        "test:slow:second",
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
   * @see {@link CheckTier} for the schema that distinguishes the cases including `"loop"` and `"ci"`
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
 * @see {@link RootRun.Encoded} for the input alternatives including `"tests"` and `"lint"`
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
     * the scratchpad and package linters and the module-cycles law; `build` gives the production build. Nothing is checked less than
     * when each line called turbo itself.
     *
     * @category getters
     */
    rootRunTasks: schema.match({
      tests: (): ReadonlyArray<string> => [
        "test",
        "test:second",
        "test:third",
        "prove",
        "verify",
        "test:slow",
        "test:slow:second",
        "test:live"
      ],
      lint: (): ReadonlyArray<string> => ["lint", "@beep/repo-cli#cycles:check", "@beep/repo-cli#scratch-lint:check"],
      build: (): ReadonlyArray<string> => ["build"]
    })
  }))
)

export type RootRun = typeof RootRun.Type

export declare namespace RootRun {
  /**
   * `RootRun` as it is written.
   *
   * @see {@link RootRun} for the schema that distinguishes the cases including `"tests"` and `"lint"`
   * @category models
   */
  export type Encoded = "tests" | "lint" | "build"
}

/**
 * The tasks `check proofs` gives turbo: the models' proofs, Verify's search, both sets of the fold and a sample of the
 * mutants, as `bun run beep check proofs` ran them; with `--nightly`, the walks and every mutant too, nothing
 * replayed, as `bun run beep check proofs --nightly` ran them.
 *
 * **Example** (Selecting the proof tasks for a short run)
 *
 * ```ts
 * import { proofsTasks } from "./CheckTier.schema.ts"
 *
 * proofsTasks(false) // => ["prove", "verify", "fold", "fold:second", "mutants:sample"]
 * ```
 *
 * @category getters
 */
export const proofsTasks = (nightly: boolean): ReadonlyArray<string> =>
  nightly
    ? ["prove", "verify", "fold", "fold:second", "explore", "mutants", "--force"]
    : ["prove", "verify", "fold", "fold:second", "mutants:sample"]
