/**
 * What `lint:fix` runs, as a pure plan: the oxlint fixes the lint and the root's two import laws apply, then oxfmt, over
 * the changed files or, with `--full`, every file git knows. It is beep-effect's `lint:fix` (`biome check --write` on
 * the changed files) for this repository's oxlint and oxfmt.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

/** One tool run over a batch of files, from the repository's root. */
export class LintFixStep extends S.Opaque<LintFixStep, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.NonEmptyString.pipe(S.annotateKey({ description: "What the step fixes, printed before it runs" })),
    tool: S.NonEmptyString.pipe(S.annotateKey({ description: "The executable under node_modules/.bin" })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "Its flags, then the files it is given" }))
  }).pipe($I.annotate("LintFixStep", { description: "One fixer run over a batch of files" }))
) {}
/** `LintFixStep` on the wire. */
export declare namespace LintFixStep {
  export interface Encoded {
    readonly label: string
    readonly tool: string
    readonly args: ReadonlyArray<string>
  }
}

/** The files to fix, from the repository's root, and whether they are every file or only the changed ones. */
export class LintFixInput extends S.Opaque<LintFixInput, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.String).pipe(S.annotateKey({ description: "Paths from the repository's root" })),
    full: S.Boolean.pipe(S.annotateKey({ description: "Every file git knows, not only the changed ones" }))
  }).pipe($I.annotate("LintFixInput", { description: "The files lint:fix is given" }))
) {}
/** `LintFixInput` on the wire. */
export declare namespace LintFixInput {
  export interface Encoded {
    readonly files: ReadonlyArray<string>
    readonly full: boolean
  }
}

/** The steps in order, with the sentence printed before them. */
export class LintFixPlan extends S.Opaque<LintFixPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    steps: S.Array(LintFixStep).pipe(S.annotateKey({ description: "Every fixer run, in order" })),
    sentence: S.String.pipe(S.annotateKey({ description: "The scope printed before the steps" }))
  }).pipe($I.annotate("LintFixPlan", { description: "What lint:fix runs and over which files" }))
) {}
/** `LintFixPlan` on the wire. */
export declare namespace LintFixPlan {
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

/** Whether oxlint reads a file, by its ending. */
export const isLinted = (file: string): boolean => A.some(lintedEndings, (ending) => Str.endsWith(ending)(file))

/** Every fixer over every batch, oxlint first so oxfmt has the last word on layout, as `format:check` reads it. */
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
    sentence: `lint:fix: ${input.full ? "every file git knows" : "the files changed since HEAD, untracked ones included"}: ${count(
      files.length
    )}, ${linted.length} of them linted.`
  })
}
