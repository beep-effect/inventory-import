/**
 * What `lint:fix` runs, as a pure plan: the oxlint fixes the lint and the root's two import laws apply, then oxfmt, over
 * the changed files or, with `--full`, every file git knows. The imports law's repair runs before the plan, in the same
 * process (`LintFix.task.ts`). It is beep-effect's `lint:fix` (`biome check --write` on
 * the changed files) for this repository's oxlint and oxfmt. The laws' safe fixes run in the same process too, and
 * `SafeFixesRun` is what they did, as the run prints it.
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
 * @see {@link LintFixStep.Encoded} for fields such as `label` and `tool`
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
   * @see {@link LintFixStep} for the schema that checks fields such as `label` and `tool`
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
 * @see {@link LintFixScope.Encoded} for the input alternatives including `"changed"` and `"every"`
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
   * @see {@link LintFixScope} for the schema that distinguishes the cases including `"changed"` and `"every"`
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
 * @see {@link LintFixInput.Encoded} for the `files` and `scope` fields
 * @see {@link LintFixScope} for which files to include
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
   * @see {@link LintFixInput} for the schema that checks the `files` and `scope` fields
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
 * @see {@link LintFixPlan.Encoded} for the `steps` and `sentence` fields
 * @see {@link LintFixStep} for the actions in the plan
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
   * @see {@link LintFixPlan} for the schema that checks the `steps` and `sentence` fields
   * @category models
   */
  export interface Encoded {
    readonly steps: ReadonlyArray<LintFixStep.Encoded>
    readonly sentence: string
  }
}

/**
 * What the safe fixes made of one file in a lint:fix run
 *
 * **Details**
 *
 * `Fixed`: the fixes' text was written back; `laws` names the law of each place written, once a place, in the order
 * written. `Unchanged`: no fix wrote anything, or no law with a fix reads the file. `Left`: the file was left as it
 * was, because a fix stopped, the fixes did not settle, the text could not be read, a fix's rewrites made text that
 * could not be read, or the file changed while it was fixed; `laws` names the laws concerned (none when the text
 * itself could not be read) and `why` says what happened.
 *
 * @see {@link SafeFixFile.Encoded} for the input alternatives including `Fixed.Encoded` and `Unchanged.Encoded`
 * @category models
 */
export const SafeFixFile = S.TaggedUnion({
  Fixed: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    laws: S.NonEmptyArray(S.NonEmptyString.pipe(S.annotateKey({ description: "The law of one place written" }))).pipe(
      S.annotateKey({ description: "The check name of each place's law, once a place" })
    )
  },
  Unchanged: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, from the repository's root" }))
  },
  Left: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    laws: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "The check name of one law concerned" }))).pipe(
      S.annotateKey({ description: "The laws concerned; none when the text itself could not be read" })
    ),
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the file was left as it was" }))
  }
}).pipe($I.annotate("SafeFixFile", { description: "What the safe fixes made of one file in a lint:fix run" }))

export type SafeFixFile = typeof SafeFixFile.Type

export declare namespace SafeFixFile {
  /**
   * Narrows `SafeFixFile` to records whose `_tag` is `"Fixed"`.
   *
   * @category models
   */
  export type Fixed = Extract<SafeFixFile, { readonly _tag: "Fixed" }>
  /**
   * The wire representation of the `Fixed` case of `SafeFixFile` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Fixed {
    /**
     * The `Fixed` case of `SafeFixFile` in its serialized form, with `file` and `laws`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Fixed"
      readonly file: string
      readonly laws: A.NonEmptyReadonlyArray<string>
    }
  }
  /**
   * Narrows `SafeFixFile` to records whose `_tag` is `"Unchanged"`.
   *
   * @category models
   */
  export type Unchanged = Extract<SafeFixFile, { readonly _tag: "Unchanged" }>
  /**
   * The wire representation of the `Unchanged` case of `SafeFixFile` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unchanged {
    /**
     * The `Unchanged` case of `SafeFixFile` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unchanged"
      readonly file: string
    }
  }
  /**
   * Narrows `SafeFixFile` to records whose `_tag` is `"Left"`.
   *
   * @category models
   */
  export type Left = Extract<SafeFixFile, { readonly _tag: "Left" }>
  /**
   * The wire representation of the `Left` case of `SafeFixFile` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Left {
    /**
     * The `Left` case of `SafeFixFile` in its serialized form, with `file`, `laws` and `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Left"
      readonly file: string
      readonly laws: ReadonlyArray<string>
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `SafeFixFile` schema.
   *
   * @see {@link SafeFixFile} for the schema that distinguishes the cases including `Fixed.Encoded` and `Unchanged.Encoded`
   * @category models
   */
  export type Encoded = Fixed.Encoded | Unchanged.Encoded | Left.Encoded
}

/**
 * One law's safe fixes in a lint:fix run
 *
 * **Details**
 *
 * `law` is the law's check name (`hazards:check`); `files` counts the files it wrote in and `places` the places it
 * wrote, over the run.
 *
 * @see {@link LintLawFixed.Encoded} for fields such as `law` and `files`
 * @category models
 */
export class LintLawFixed extends S.Opaque<LintLawFixed, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The law's check name" })),
    files: S.Natural.pipe(S.annotateKey({ description: "The files it wrote in" })),
    places: S.Natural.pipe(S.annotateKey({ description: "The places it wrote" }))
  }).pipe($I.annotate("LintLawFixed", { description: "One law's safe fixes in a lint:fix run" }))
) {}
export declare namespace LintLawFixed {
  /**
   * `LintLawFixed` on the wire.
   *
   * @see {@link LintLawFixed} for the schema that checks fields such as `law` and `files`
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly files: number
    readonly places: number
  }
}

/**
 * What the safe fixes did in a lint:fix run
 *
 * **Details**
 *
 * `fixed` holds each law that wrote, by its check name; `left` the files left as they were, each with why. A law's
 * fix leaves a file that law's ledger holds places for: the runner of the safe fixes guards it (`LedgerGuard`), so
 * the run neither counts nor names such a file.
 *
 * @see {@link SafeFixesRun.Encoded} for the `fixed` and `left` fields
 * @category models
 */
export class SafeFixesRun extends S.Opaque<SafeFixesRun, { readonly brand: unique symbol }>()(
  S.Struct({
    fixed: S.Array(LintLawFixed).pipe(S.annotateKey({ description: "Each law that wrote, by its check name" })),
    left: S.Array(SafeFixFile.cases.Left.pipe(S.annotateKey({ description: "One file left as it was" }))).pipe(
      S.annotateKey({ description: "The files left as they were, each with why" })
    )
  }).pipe($I.annotate("SafeFixesRun", { description: "What the safe fixes did in a lint:fix run" }))
) {}
export declare namespace SafeFixesRun {
  /**
   * `SafeFixesRun` on the wire.
   *
   * @see {@link SafeFixesRun} for the schema that checks the `fixed` and `left` fields
   * @category models
   */
  export interface Encoded {
    readonly fixed: ReadonlyArray<LintLawFixed.Encoded>
    readonly left: ReadonlyArray<SafeFixFile.Left.Encoded>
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
