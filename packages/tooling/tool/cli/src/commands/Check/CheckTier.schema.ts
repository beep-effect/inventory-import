/**
 * The three tiers of the check (goals/merge-conflicts, step 5; Benjamin, 2026-11-29: "No registry"): which package
 * tasks each runs. Every tier runs every law as well, each a task of the tooling package's `turbo.json`
 * (goals/root-scripts), read from there, so a new law is one task there and one script beside it, each on its own
 * line, and no list names it.
 *
 * @packageDocumentation
 */

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Check/CheckTier.schema")

/**
 * A tier of the check: `loop` (`bun run check`, before every push), `ci` (`bun run beep check run --tier ci`, CI's `rest` job) or
 * `full` (`bun run check:full`, before a release).
 *
 * @category schemas
 */
export const CheckTier = LiteralKit(["loop", "ci", "full"]).pipe(
  $I.annoteSchema("CheckTier", { description: "A tier of the check: loop, ci or full" })
)

/**
 * The decoded value of `CheckTier`.
 *
 * @category models
 */
export type CheckTier = typeof CheckTier.Type

/**
 * `CheckTier` as it is written.
 *
 * @category models
 */
export declare namespace CheckTier {
  export type Encoded = "loop" | "ci" | "full"
}

/**
 * The package tasks each tier runs, in the order turbo is given them.
 *
 * @example tierTasks("ci") // ["check", "lint", "test", "build"]
 */
export const tierTasks = CheckTier.match({
  loop: (): ReadonlyArray<string> => [
    "check",
    "lint",
    "test",
    "prove",
    "doc-categories:check",
    "doc-annotation-leads:check"
  ],
  ci: (): ReadonlyArray<string> => ["check", "lint", "test", "build"],
  full: (): ReadonlyArray<string> => [
    "check",
    "lint",
    "test",
    "prove",
    "verify",
    "fold",
    "mutants:sample",
    "doc-categories:check",
    "doc-annotation-leads:check",
    "test:slow",
    "test:live",
    "reason",
    "build"
  ]
})

/**
 * The tasks `check proofs` gives turbo: the models' proofs, Verify's search, the fold and a sample of the mutants, as
 * `bun run beep check proofs` ran them; with `--nightly`, the walks and every mutant too, nothing replayed, as
 * `bun run beep check proofs --nightly` ran them.
 *
 * @example proofsTasks(false) // ["prove", "verify", "fold", "mutants:sample"]
 */
export const proofsTasks = (nightly: boolean): ReadonlyArray<string> =>
  nightly ? ["prove", "verify", "fold", "explore", "mutants", "--force"] : ["prove", "verify", "fold", "mutants:sample"]
