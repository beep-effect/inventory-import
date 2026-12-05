/**
 * A commit checks dependents' types and lint, but only changed packages' own tests (Benjamin, 2026-11-26).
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
 * @category models
 */
export class CheckPackage extends S.Opaque<CheckPackage, { readonly brand: unique symbol }>()(
  ProfilePackage.mapFields(Struct.pick(["name", "scripts", "dependencies"])).pipe(
    $I.annotate("CheckPackage", { description: "A workspace's check tasks and dependency edges" })
  )
) {
  static readonly is = S.is(CheckPackage)
}
/** `CheckPackage` on the wire. */
export declare namespace CheckPackage {
  /**
   * `CheckPackage` on the wire.
   *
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
/** `ChangedCheckInput` on the wire. */
export declare namespace ChangedCheckInput {
  /**
   * `ChangedCheckInput` on the wire.
   *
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
/** `ChangedCheckPlan` on the wire. */
export declare namespace ChangedCheckPlan {
  /**
   * `ChangedCheckPlan` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly words: ReadonlyArray<string>
    readonly sentence: string
  }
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
      A.filter(["test", "prove"], (script) => A.contains(pkg.scripts, script)),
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
/** `TurboPackages` on the wire. */
export declare namespace TurboPackages {
  /**
   * `TurboPackages` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly packages: { readonly items: ReadonlyArray<{ readonly name: string }> }
  }
}

/**
 * Bun removes `run`'s separator; restore it for this forwarding command while retaining its own help. A leading
 * `--base <commit>` is the command's own flag and stays before the separator.
 *
 * @category combinators
 */
export const changedCheckArguments = (args: ReadonlyArray<string>): ReadonlyArray<string> => {
  if (A.join(A.take(args, 2), " ") !== "check changed" || args.length < 3) return args
  if (O.contains(A.get(args, 2), "--base") && args.length >= 4) {
    const after = A.drop(args, 4)
    const forwarded = O.contains(A.head(after), "--") ? A.drop(after, 1) : after
    return [...A.take(args, 4), ...(A.isReadonlyArrayNonEmpty(forwarded) ? ["--", ...forwarded] : [])]
  }
  const rest = A.drop(args, 2)
  if (
    A.some(A.take(rest, 1), (arg) =>
      A.contains(["--", "--help", "-h", "--version", "--completions", "--wizard", "--log-level"], arg)
    )
  )
    return args
  return ["check", "changed", "--", ...rest]
}
