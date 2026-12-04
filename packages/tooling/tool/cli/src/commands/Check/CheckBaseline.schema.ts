/**
 * The cases of the check-footprint baseline, as data: what each runs under `bun`, and the one file the one-file case
 * edits. `check baseline <case>` runs a case and records each run under a label; `check history --summary` reads them.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A case of the check-footprint baseline
 *
 * **Details**
 *
 * A case of the baseline: a warm `bun run check`, `check:changed` after a one-file edit, a push of a code change and
 * of a document change through `ci preflight`, and three single tasks of the CLI package (its types, its promises
 * law, its tests).
 *
 * @category models
 */
// literal-case: typed on the command line (`beep check baseline <case>`)
export const BaselineCase = LiteralKit([
  "warm",
  "changed-one-file",
  "push-code",
  "push-document",
  "types",
  "promises",
  "tests"
]).pipe($I.annotate("BaselineCase", { description: "A case of the check-footprint baseline" }))

export type BaselineCase = typeof BaselineCase.Type

export declare namespace BaselineCase {
  /**
   * `BaselineCase` as it is written.
   *
   * @category models
   */
  export type Encoded = "warm" | "changed-one-file" | "push-code" | "push-document" | "types" | "promises" | "tests"
}

/**
 * The file the one-file case edits: a package nothing else depends on, so the change reaches one package.
 *
 * @category constants
 */
export const baselineFile = "packages/drivers/agent-record-ingest/src/internal/bucket.ts"

/** The words under `bun` that run one CLI task through `check run`, so it is recorded. */
const recordedTask = (words: ReadonlyArray<string>): ReadonlyArray<string> => [
  "run",
  "beep",
  "check",
  "run",
  "--",
  "turbo",
  "run",
  ...words
]

/**
 * The words under `bun` that run a case. A push case is `ci preflight <ref>`: the hook's own work with no push; with
 * no ref it is the words without one, which the command refuses before it runs anything.
 *
 * @category getters
 */
export const baselineWords = (input: {
  readonly case: BaselineCase
  readonly ref: O.Option<string>
}): ReadonlyArray<string> => {
  const preflight = (): ReadonlyArray<string> => ["run", "beep", "ci", "preflight", ...O.toArray(input.ref)]
  return BaselineCase.match(input.case, {
    warm: () => ["run", "check"],
    "changed-one-file": () => ["run", "check:changed"],
    "push-code": preflight,
    "push-document": preflight,
    types: () => recordedTask(["check", "--filter=@beep/repo-cli", "--only", "--force"]),
    promises: () => recordedTask(["@beep/repo-cli#promises:check", "--only"]),
    tests: () => recordedTask(["test", "--filter=@beep/repo-cli", "--only", "--force"])
  })
}
