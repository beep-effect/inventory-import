/**
 * What `lint:fix` runs, as a pure plan: the oxlint fixes the lint and the root's two import laws apply, then oxfmt, over
 * the changed files or, with `--full`, every file git knows. The imports law's repair runs before the plan, in the same
 * process (`LintFix.task.ts`). It is beep-effect's `lint:fix` (`biome check --write` on
 * the changed files) for this repository's oxlint and oxfmt.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * One fixer run over a batch of files
 *
 * **Details**
 *
 * One tool run over a batch of files, from the repository's root.
 *
 * @category models
 */
export class LintFixStep extends S.Opaque<LintFixStep, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.NonEmptyString.pipe(S.annotateKey({ description: "What the step fixes, printed before it runs" })),
    tool: S.NonEmptyString.pipe(S.annotateKey({ description: "The executable under node_modules/.bin" })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "Its flags, then the files it is given" }))
  }).pipe($I.annotate("LintFixStep", { description: "One fixer run over a batch of files" }))
) {}
export declare namespace LintFixStep {
  /**
   * `LintFixStep` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly tool: string
    readonly args: ReadonlyArray<string>
  }
}

/**
 * Which files lint:fix was given
 *
 * **Details**
 *
 * `changed`: the files changed since `HEAD` and the untracked ones; `every`: every file git knows (`--full`); `staged`:
 * the wholly staged files, for the pre-commit hook (`--staged`).
 *
 * @category models
 */
// literal-case: the scope a run names, printed in its first sentence
export const LintFixScope = LiteralKit(["changed", "every", "staged"]).pipe(
  $I.annotate("LintFixScope", { description: "Which files lint:fix was given" })
)

export type LintFixScope = typeof LintFixScope.Type

export declare namespace LintFixScope {
  /**
   * `LintFixScope` encodes as `"changed"`, `"every"` or `"staged"`.
   *
   * @category models
   */
  export type Encoded = "changed" | "every" | "staged"
}

/** What the first sentence calls a scope. */
const scopeWords = LintFixScope.match({
  changed: () => "the files changed since HEAD, untracked ones included",
  every: () => "every file git knows",
  staged: () => "the wholly staged files"
})

/**
 * The files lint:fix is given
 *
 * **Details**
 *
 * The files to fix, from the repository's root, and which files they are.
 *
 * @category models
 */
export class LintFixInput extends S.Opaque<LintFixInput, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.String).pipe(S.annotateKey({ description: "Paths from the repository's root" })),
    scope: LintFixScope.pipe(S.annotateKey({ description: "Which files they are" }))
  }).pipe($I.annotate("LintFixInput", { description: "The files lint:fix is given" }))
) {}
export declare namespace LintFixInput {
  /**
   * `LintFixInput` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly files: ReadonlyArray<string>
    readonly scope: LintFixScope.Encoded
  }
}

/**
 * What lint:fix runs and over which files
 *
 * **Details**
 *
 * The steps in order, with the sentence printed before them.
 *
 * @category models
 */
export class LintFixPlan extends S.Opaque<LintFixPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    steps: S.Array(LintFixStep).pipe(S.annotateKey({ description: "Every fixer run, in order" })),
    sentence: S.String.pipe(S.annotateKey({ description: "The scope printed before the steps" }))
  }).pipe($I.annotate("LintFixPlan", { description: "What lint:fix runs and over which files" }))
) {}
export declare namespace LintFixPlan {
  /**
   * `LintFixPlan` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly steps: ReadonlyArray<LintFixStep.Encoded>
    readonly sentence: string
  }
}

/** The endings oxlint reads; oxfmt is given every file and leaves alone the ones it does not format. */
// literal-case: file endings
const lintedEndings = [".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx"] as const

/** Files per run, so a `--full` run stays far below the system's limit on one command's arguments. */
const batchSize = 400

/** oxlint's fixers, in order: each package's own lint (its nested `.oxlintrc.json`), then the two import laws. */
const oxlintFixers = [
  { label: "oxlint --fix (each package's lint)", flags: ["--quiet", "--fix"] },
  {
    label: "oxlint --fix (type-imports)",
    flags: ["--disable-nested-config", "--quiet", "--fix", "-c", ".oxlintrc.type-imports.jsonc"]
  },
  {
    label: "oxlint --fix (sort-imports)",
    flags: ["--disable-nested-config", "--quiet", "--fix", "-c", ".oxlintrc.sort-imports.jsonc"]
  }
] as const

/**
 * Whether oxlint reads a file, by its ending.
 *
 * @category predicates
 */
export const isLinted = (file: string): boolean => A.some(lintedEndings, (ending) => Str.endsWith(ending)(file))

/**
 * Every fixer over every batch, oxlint first so oxfmt has the last word on layout, as `format:check` reads it.
 *
 * @category constructors
 */
export const lintFixPlan = (input: LintFixInput): LintFixPlan => {
  const files = A.dedupe(input.files)
  const linted = A.filter(files, isLinted)
  const batches = (some: ReadonlyArray<string>) => (A.isReadonlyArrayEmpty(some) ? [] : A.chunksOf(some, batchSize))
  const typescript = A.filter(linted, (file) => /\.(?:[cm]?ts|tsx)$/.test(file))
  const effect = A.map(batches(typescript), (batch) =>
    LintFixStep.make({
      label: "Effect pipe suggestions",
      tool: "oxlint",
      args: [
        "--disable-nested-config",
        "--type-aware",
        "--fix-suggestions",
        "-c",
        ".oxlintrc.effect-fixes.jsonc",
        "--no-error-on-unmatched-pattern",
        "--",
        ...batch
      ]
    })
  )
  const scratchpad = A.map(batches(A.filter(typescript, Str.startsWith("scratchpad/"))), (batch) =>
    LintFixStep.make({
      label: "oxfmt (scratchpad TypeScript)",
      tool: "oxfmt",
      args: ["-c", "oxfmt.scratchpad.config.ts", ...batch]
    })
  )
  const oxlint = A.flatMap(oxlintFixers, ({ label, flags }) =>
    A.map(batches(linted), (batch) =>
      LintFixStep.make({ label, tool: "oxlint", args: [...flags, "--no-error-on-unmatched-pattern", ...batch] })
    )
  )
  const oxfmt = A.map(batches(files), (batch) =>
    LintFixStep.make({ label: "oxfmt", tool: "oxfmt", args: ["--no-error-on-unmatched-pattern", ...batch] })
  )
  const count = (n: number) => `${n} file${n === 1 ? "" : "s"}`
  return LintFixPlan.make({
    steps: [...effect, ...oxlint, ...scratchpad, ...oxfmt],
    sentence: `lint:fix: ${scopeWords(input.scope)}: ${count(files.length)}, ${linted.length} of them linted.`
  })
}
