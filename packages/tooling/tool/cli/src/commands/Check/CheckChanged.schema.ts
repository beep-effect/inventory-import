/**
 * Selects type and lint checks for changed packages and their dependents. Tests run for the changed packages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { ProfilePackage } from "./CheckProfile.schema.ts"

/**
 * A workspace's check tasks and dependency edges
 *
 * **Details**
 *
 * The workspace facts the planner needs: a workspace as the profile reads it, without its folder.
 *
 * @see {@link CheckPackage.Encoded} for fields such as `name` and `scripts`
 * @see {@link ProfilePackage} for the original profile record including the workspace folder
 * @category models
 */
export class CheckPackage extends S.Opaque<CheckPackage, { readonly brand: unique symbol }>()(
  ProfilePackage.mapFields(Struct.pick(["name", "scripts", "dependencies"])).pipe(
    $I.annotate("CheckPackage", { description: "A workspace's check tasks and dependency edges" })
  )
) {
  static readonly is = S.is(CheckPackage)
}
export declare namespace CheckPackage {
  /**
   * `CheckPackage` on the wire.
   *
   * @see {@link CheckPackage} for the schema that checks fields such as `name` and `scripts`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly scripts: ReadonlyArray<string>
    readonly dependencies: ReadonlyArray<string>
  }
}

/**
 * Everything needed to plan a changed check
 *
 * **Details**
 *
 * Selection and manifest facts, independent of git and turbo.
 *
 * @see {@link ChangedCheckInput.Encoded} for fields such as `base` and `changedPackages`
 * @category models
 */
export class ChangedCheckInput extends S.Opaque<ChangedCheckInput, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.NonEmptyString.pipe(S.annotateKey({ description: "The merge base with origin/main" })),
    changedPackages: S.Array(S.String).pipe(S.annotateKey({ description: "Packages selected by turbo's git filter" })),
    packages: S.Array(CheckPackage).pipe(S.annotateKey({ description: "Every workspace's manifest facts" })),
    rootTasks: S.Array(S.String).pipe(S.annotateKey({ description: "The //# words from the root check script" })),
    globalChange: S.Boolean.pipe(S.annotateKey({ description: "A shared root configuration or lockfile changed" }))
  }).pipe($I.annotate("ChangedCheckInput", { description: "Everything needed to plan a changed check" }))
) {
  static readonly is = S.is(ChangedCheckInput)
}
export declare namespace ChangedCheckInput {
  /**
   * `ChangedCheckInput` on the wire.
   *
   * @see {@link ChangedCheckInput} for the schema that checks fields such as `base` and `changedPackages`
   * @category models
   */
  export interface Encoded {
    readonly base: string
    readonly changedPackages: ReadonlyArray<string>
    readonly packages: ReadonlyArray<CheckPackage.Encoded>
    readonly rootTasks: ReadonlyArray<string>
    readonly globalChange: boolean
  }
}

/**
 * The turbo command and its stated scope
 *
 * **Details**
 *
 * One turbo invocation, with a sentence saying which tests it runs.
 *
 * @see {@link ChangedCheckPlan.Encoded} for the `words` and `sentence` fields
 * @category models
 */
export class ChangedCheckPlan extends S.Opaque<ChangedCheckPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    words: S.Array(S.String).pipe(S.annotateKey({ description: "Executable and arguments for the shared runner" })),
    sentence: S.String.pipe(S.annotateKey({ description: "The scope printed before turbo starts" }))
  }).pipe($I.annotate("ChangedCheckPlan", { description: "The turbo command and its stated scope" }))
) {
  static readonly is = S.is(ChangedCheckPlan)
}
export declare namespace ChangedCheckPlan {
  /**
   * `ChangedCheckPlan` on the wire.
   *
   * @see {@link ChangedCheckPlan} for the schema that checks the `words` and `sentence` fields
   * @category models
   */
  export interface Encoded {
    readonly words: ReadonlyArray<string>
    readonly sentence: string
  }
}

/**
 * How much of a change a local run checks
 *
 * **Details**
 *
 * `first` runs the plan's first stage, the laws the change touches, as `check:changed` and the pre-push hook do;
 * `reached` also runs what the change reaches that CI's heavy jobs own: the type-check, lint, tests and proofs of
 * `check changed`, or every step CI selects for `ci preflight`.
 *
 * @see {@link LocalStage.Encoded} for the input alternatives `"first"` and `"reached"`
 * @category models
 */
// literal-case: typed on the command line (`beep check changed --stage first|reached`)
export const LocalStage = LiteralKit(["first", "reached"]).pipe(
  $I.annotate("LocalStage", { description: "How much of a change a local run checks" })
)

export type LocalStage = typeof LocalStage.Type

export declare namespace LocalStage {
  /**
   * `LocalStage` as it is written.
   *
   * @see {@link LocalStage} for the schema that distinguishes the cases `"first"` and `"reached"`
   * @category models
   */
  export type Encoded = "first" | "reached"
}

/** What changed: shared root configuration (every package), no package, or some packages. */
const ChangedScope = LiteralKit(["Global", "None", "Some"])
type ChangedScope = typeof ChangedScope.Type

/**
 * Plans one invocation; root laws always run whole because most read the whole tree and take seconds.
 *
 * @category constructors
 */
export const changedCheckPlan = (input: ChangedCheckInput): ChangedCheckPlan => {
  const changed = A.filter(input.packages, (pkg) => input.globalChange || A.contains(input.changedPackages, pkg.name))
  let affected = A.map(changed, (pkg) => pkg.name)
  for (;;) {
    const next = A.map(
      A.filter(
        input.packages,
        (pkg) =>
          A.contains(affected, pkg.name) || A.some(pkg.dependencies, (dependency) => A.contains(affected, dependency))
      ),
      (pkg) => pkg.name
    )
    if (next.length === affected.length) break
    affected = next
  }
  const tests = A.flatMap(changed, (pkg) =>
    A.map(
      A.filter(["test", "test:second", "test:third", "prove"], (script) => A.contains(pkg.scripts, script)),
      (script) => `${pkg.name}#${script}`
    )
  )
  const shortBase = Str.slice(0, 8)(input.base)
  const scope: ChangedScope = input.globalChange ? "Global" : A.isReadonlyArrayEmpty(changed) ? "None" : "Some"
  const said = ChangedScope.match(scope, {
    Global: () =>
      `shared root configuration changed since ${shortBase}; every package's own tests and proofs, type-check and lint (${changed.length} packages), and all root laws.`,
    None: () => `no package changed since ${shortBase}; root laws only.`,
    Some: () =>
      `${changed.length} package${changed.length === 1 ? "" : "s"} changed since ${shortBase} (${A.join(
        A.map(changed, (pkg) => pkg.name),
        ", "
      )}); their own tests and proofs, type-check and lint of ${affected.length} package${affected.length === 1 ? "" : "s"} (changed packages and their dependents), and all root laws. Dependents' tests run in \`bun run check\`.`
  })
  return ChangedCheckPlan.make({
    words: [
      "turbo",
      "run",
      ...(A.isReadonlyArrayEmpty(changed) ? [] : ["check", "lint"]),
      ...input.rootTasks,
      ...tests,
      ...(ChangedScope.is.Some(scope) ? [`--filter=...[${input.base}]`] : [])
    ],
    sentence: `check:changed: ${said}`
  })
}

/**
 * The selected package names from turbo ls
 *
 * **Details**
 *
 * The package list turbo prints with `ls --output=json`; unrelated metadata is ignored.
 *
 * @see {@link TurboPackages.Encoded} for the `packages` field
 * @category models
 */
export class TurboPackages extends S.Opaque<TurboPackages, { readonly brand: unique symbol }>()(
  S.Struct({
    packages: S.Struct({
      items: S.Array(S.Struct({ name: S.String.pipe(S.annotateKey({ description: "Selected workspace name" })) })).pipe(
        S.annotateKey({ description: "Selected workspaces" })
      )
    }).pipe(S.annotateKey({ description: "Turbo's selected package list" }))
  }).pipe($I.annotate("TurboPackages", { description: "The selected package names from turbo ls" }))
) {
  static readonly is = S.is(TurboPackages)
  static readonly FromJson = S.fromJsonString(TurboPackages).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}
export declare namespace TurboPackages {
  /**
   * `TurboPackages` on the wire.
   *
   * @see {@link TurboPackages} for the schema that checks the `packages` field
   * @category models
   */
  export interface Encoded {
    readonly packages: { readonly items: ReadonlyArray<{ readonly name: string }> }
  }
}

/** The command's own flags, each with its value, which stay before the separator. */
const ownFlags: ReadonlyArray<string> = ["--base", "--stage"]

/** How many leading words are the command's own flags with their values. */
const ownWords = (rest: ReadonlyArray<string>): number =>
  O.exists(A.head(rest), (word) => A.contains(ownFlags, word)) && rest.length >= 2 ? 2 + ownWords(A.drop(rest, 2)) : 0

/** The words that, first after the command, leave its words as they are: the separator and the help flags. */
const keptFirst: ReadonlyArray<string> = ["--", "--help", "-h", "--version", "--completions", "--wizard", "--log-level"]

/** Whether the words after the command are left as they are: no flag of its own, then a separator or a help flag. */
const leftAsIs = (rest: ReadonlyArray<string>): boolean =>
  ownWords(rest) === 0 && O.exists(A.head(rest), (word) => A.contains(keptFirst, word))

/** The words for turbo, without a separator a caller already put before them. */
const withoutSeparator = (words: ReadonlyArray<string>): ReadonlyArray<string> =>
  O.contains(A.head(words), "--") ? A.drop(words, 1) : words

/**
 * Bun removes `run`'s separator; restore it for this forwarding command while retaining its own help. Leading
 * `--base <commit>` and `--stage <stage>` are the command's own flags and stay before the separator.
 *
 * @category combinators
 */
export const changedCheckArguments = (args: ReadonlyArray<string>): ReadonlyArray<string> => {
  const rest = A.drop(args, 2)
  if (A.join(A.take(args, 2), " ") !== "check changed" || !A.isReadonlyArrayNonEmpty(rest) || leftAsIs(rest))
    return args
  const own = ownWords(rest)
  const forwarded = withoutSeparator(A.drop(rest, own))
  return [...A.take(args, 2 + own), ...(A.isReadonlyArrayNonEmpty(forwarded) ? ["--", ...forwarded] : [])]
}
