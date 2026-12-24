/**
 * The law tasks that name no inputs in their `turbo.json` because what they read is the whole tree, each with why. Every
 * other law task names the files it reads, so a change that touches none of them leaves the law out; `bun run beep laws
 * law-inputs` refuses a law task that does neither, and a name here that names inputs or is no law task.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A law task that reads the whole tree
 *
 * **Details**
 *
 * A law task, by its name in the `turbo.json` that declares it, that names no `inputs` because no set of globs holds
 * what it reads: any file of the tree, git's own index, or what is installed can change its answer. Its reason is in
 * {@link wholeTreeReasons}.
 *
 * @see {@link WholeTreeLaw.Encoded} for the task names that require a full run
 * @category models
 */
// literal-case: the names of turbo tasks, as the tooling package's turbo.json keys them
export const WholeTreeLaw = LiteralKit([
  "configs-tests:check",
  "configs:check",
  "ledger-laws:check",
  "patches:check",
  "private-paths:check",
  "scratch:check",
  "tracked-ignored:check"
]).pipe($I.annotate("WholeTreeLaw", { description: "A law task that reads the whole tree" }))

export type WholeTreeLaw = typeof WholeTreeLaw.Type

export declare namespace WholeTreeLaw {
  /**
   * `WholeTreeLaw` as it is written: a task's name in its `turbo.json`.
   *
   * @see {@link WholeTreeLaw} for how the schema recognizes tasks that need the whole tree
   * @category models
   */
  export type Encoded =
    | "configs-tests:check"
    | "configs:check"
    | "ledger-laws:check"
    | "patches:check"
    | "private-paths:check"
    | "scratch:check"
    | "tracked-ignored:check"
}

/**
 * Why each law task of `WholeTreeLaw` names no inputs: what it reads that no glob holds.
 *
 * @category constants
 */
export const wholeTreeReasons: R.ReadonlyRecord<WholeTreeLaw, string> = {
  "configs-tests:check":
    "a type-aware program over the tests' projects: every committed tsconfig and code file, tsconfig.base.json and the installed types and tools",
  "configs:check":
    "a type-aware program: every committed tsconfig and code file, tsconfig.base.json and the installed types and tools",
  "ledger-laws:check":
    "a container, not a law: it runs the ledger laws (`LedgerLaw`) one after another in one process, and reads what each of them reads",
  "patches:check": "the installed packages the patches change, which no glob of the repository names",
  "private-paths:check": "every text file git would commit, since any of them can hold a private path",
  "scratch:check":
    "a type-aware program over every experiment, which reaches any workspace by an import and the installed types, and each experiment's folder walked on disk, ignored files included",
  "tracked-ignored:check": "git's index against every ignore rule and reserved output path"
}
