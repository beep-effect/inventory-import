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

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ProfilePackage } from "./CheckProfile.schema.ts"

const $I = $RepoCliId.create("commands/Check/CheckChanged.schema")

/** The workspace facts the planner needs: a workspace as the profile reads it, without its folder. */
export class CheckPackage extends S.Opaque<CheckPackage, { readonly brand: unique symbol }>()(
  ProfilePackage.mapFields(Struct.pick(["name", "scripts", "dependencies"])).pipe(
    $I.annoteSchema("CheckPackage", { description: "A workspace's check tasks and dependency edges" })
  )
) {}
/** `CheckPackage` on the wire. */
export declare namespace CheckPackage {
  export interface Encoded {
    readonly name: string
    readonly scripts: ReadonlyArray<string>
    readonly dependencies: ReadonlyArray<string>
  }
}

/** Selection and manifest facts, independent of git and turbo. */
export class ChangedCheckInput extends S.Opaque<ChangedCheckInput, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.NonEmptyString.pipe(S.annotateKey({ description: "The merge base with origin/main" })),
    changedPackages: S.Array(S.String).pipe(S.annotateKey({ description: "Packages selected by turbo's git filter" })),
    packages: S.Array(CheckPackage).pipe(S.annotateKey({ description: "Every workspace's manifest facts" })),
    rootTasks: S.Array(S.String).pipe(S.annotateKey({ description: "The //# words from the root check script" })),
    globalChange: S.Boolean.pipe(S.annotateKey({ description: "A shared root configuration or lockfile changed" }))
  }).pipe($I.annoteSchema("ChangedCheckInput", { description: "Everything needed to plan a changed check" }))
) {}
/** `ChangedCheckInput` on the wire. */
export declare namespace ChangedCheckInput {
  export interface Encoded {
    readonly base: string
    readonly changedPackages: ReadonlyArray<string>
    readonly packages: ReadonlyArray<CheckPackage.Encoded>
    readonly rootTasks: ReadonlyArray<string>
    readonly globalChange: boolean
  }
}

/** One turbo invocation, with a sentence saying which tests it runs. */
export class ChangedCheckPlan extends S.Opaque<ChangedCheckPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    words: S.Array(S.String).pipe(S.annotateKey({ description: "Executable and arguments for the shared runner" })),
    sentence: S.String.pipe(S.annotateKey({ description: "The scope printed before turbo starts" }))
  }).pipe($I.annoteSchema("ChangedCheckPlan", { description: "The turbo command and its stated scope" }))
) {}
/** `ChangedCheckPlan` on the wire. */
export declare namespace ChangedCheckPlan {
  export interface Encoded {
    readonly words: ReadonlyArray<string>
    readonly sentence: string
  }
}

/** What changed: shared root configuration (every package), no package, or some packages. */
const ChangedScope = LiteralKit(["global", "none", "some"])
type ChangedScope = typeof ChangedScope.Type

/** Plans one invocation; root laws always run whole because most read the whole tree and take seconds. */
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
  const affectedPackages = A.filter(input.packages, (pkg: CheckPackage) => A.contains(affected, pkg.name))
  const documentation = A.flatMap(affectedPackages, (pkg: CheckPackage) =>
    A.map(
      A.filter(["doc-categories:check", "doc-annotation-leads:check"], (task) => A.contains(pkg.scripts, task)),
      (task) => `${pkg.name}#${task}`
    )
  )
  const shortBase = Str.slice(0, 8)(input.base)
  const scope: ChangedScope = input.globalChange ? "global" : A.isReadonlyArrayEmpty(changed) ? "none" : "some"
  const said = ChangedScope.match(scope, {
    global: () =>
      `shared root configuration changed since ${shortBase}; every package's own tests and proofs, type-check and lint (${changed.length} packages), and all root laws.`,
    none: () => `no package changed since ${shortBase}; root laws only.`,
    some: () =>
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
      ...documentation,
      ...(ChangedScope.is.some(scope) ? [`--filter=...[${input.base}]`] : [])
    ],
    sentence: `check:changed: ${said}`
  })
}

/** The package list turbo prints with `ls --output=json`; unrelated metadata is ignored. */
export class TurboPackages extends S.Opaque<TurboPackages, { readonly brand: unique symbol }>()(
  S.Struct({
    packages: S.Struct({
      items: S.Array(S.Struct({ name: S.String.pipe(S.annotateKey({ description: "Selected workspace name" })) })).pipe(
        S.annotateKey({ description: "Selected workspaces" })
      )
    }).pipe(S.annotateKey({ description: "Turbo's selected package list" }))
  }).pipe($I.annoteSchema("TurboPackages", { description: "The selected package names from turbo ls" }))
) {}
/** `TurboPackages` on the wire. */
export declare namespace TurboPackages {
  export interface Encoded {
    readonly packages: { readonly items: ReadonlyArray<{ readonly name: string }> }
  }
}

/**
 * Bun removes `run`'s separator; restore it for this forwarding command while retaining its own help. A leading
 * `--base <commit>` is the command's own flag and stays before the separator.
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
