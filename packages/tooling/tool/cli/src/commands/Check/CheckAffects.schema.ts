/**
 * Whether a change can reach a job's subjects: a file of one of the named workspaces, of a workspace they depend on
 * at any depth, or of what every install reads (goals/repository-acceptance, step 4; Benjamin, 2026-11-29: "On
 * relevant pull requests").
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/Check/CheckAffects.schema")

/**
 * Files outside any workspace that change what every workspace is built or installed from: the root manifest and
 * lockfile, the shared compiler and turbo settings, the tool pins, the Alchemy packages kept as files, the patches
 * bun applies to installed packages, and the workflow that runs the job. A folder ends with `/`.
 */
export const everyInstallReads: ReadonlyArray<string> = [
  "package.json",
  "bun.lock",
  "tsconfig.base.json",
  "turbo.json",
  ".bun-version",
  ".tool-versions",
  "vendor/",
  "packages/patches/",
  ".github/workflows/ci.yml"
]

/** One workspace as the selection reads it. */
export class AffectsPackage extends S.Opaque<AffectsPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The workspace's package name" })),
    dir: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Its folder, from the repository's root, no slash at the end" })
    ),
    dependencies: S.Array(S.String).pipe(
      S.annotateKey({ description: "Runtime, development and peer dependency names" })
    )
  }).pipe($I.annoteSchema("AffectsPackage", { description: "A workspace's folder and dependency edges" }))
) {}

/** The encoded value of `AffectsPackage`, written out. */
export declare namespace AffectsPackage {
  export interface Encoded {
    readonly name: string
    readonly dir: string
    readonly dependencies: ReadonlyArray<string>
  }
}

/** Everything the selection needs, read from git and the manifests. */
export class AffectsInput extends S.Opaque<AffectsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.NonEmptyString.pipe(S.annotateKey({ description: "The commit the change is compared with" })),
    subjects: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The workspaces the job exercises" })),
    packages: S.Array(AffectsPackage).pipe(S.annotateKey({ description: "Every workspace" })),
    changedFiles: S.Array(S.String).pipe(
      S.annotateKey({ description: "Paths changed since the base, from the repository's root" })
    )
  }).pipe($I.annoteSchema("AffectsInput", { description: "A change and the job it may select" }))
) {}

/** The encoded value of `AffectsInput`, written out. */
export declare namespace AffectsInput {
  export interface Encoded {
    readonly base: string
    readonly subjects: ReadonlyArray<string>
    readonly packages: ReadonlyArray<AffectsPackage.Encoded>
    readonly changedFiles: ReadonlyArray<string>
  }
}

/** One changed file that selects the job, and why. */
export class AffectsMatch extends S.Opaque<AffectsMatch, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The changed path" })),
    why: S.String.pipe(S.annotateKey({ description: "The subject or shared file it reaches, in words" }))
  }).pipe($I.annoteSchema("AffectsMatch", { description: "A changed file that reaches the job" }))
) {}

/** The encoded value of `AffectsMatch`, written out. */
export declare namespace AffectsMatch {
  export interface Encoded {
    readonly file: string
    readonly why: string
  }
}

/** The answer: run or skip, the files that decided it, and the sentence the job prints. */
export class AffectsVerdict extends S.Opaque<AffectsVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    run: S.Boolean.pipe(S.annotateKey({ description: "True when some changed file reaches the job" })),
    unknownSubjects: S.Array(S.String).pipe(
      S.annotateKey({ description: "Subjects no workspace is named: the selection cannot be trusted" })
    ),
    reached: S.Array(S.String).pipe(
      S.annotateKey({ description: "The subjects and every workspace they depend on, at any depth" })
    ),
    matches: S.Array(AffectsMatch).pipe(S.annotateKey({ description: "Each changed file that selects the job" })),
    sentence: S.String.pipe(S.annotateKey({ description: "What the job prints before it runs or skips" }))
  }).pipe($I.annoteSchema("AffectsVerdict", { description: "Whether a change selects a job" }))
) {}

/** The encoded value of `AffectsVerdict`, written out. */
export declare namespace AffectsVerdict {
  export interface Encoded {
    readonly run: boolean
    readonly unknownSubjects: ReadonlyArray<string>
    readonly reached: ReadonlyArray<string>
    readonly matches: ReadonlyArray<AffectsMatch.Encoded>
    readonly sentence: string
  }
}

/** The longest folder first, so a path's workspace is the innermost one that holds it. */
const deepestFirst = Order.mapInput(Order.Number, (pkg: AffectsPackage) => -pkg.dir.length)

/** The workspace a path is in: the one whose folder is the longest that holds it. */
const owner = (packages: ReadonlyArray<AffectsPackage>, file: string) =>
  A.head(
    A.sort(
      A.filter(packages, (pkg) => Str.startsWith(`${pkg.dir}/`)(file)),
      deepestFirst
    )
  )

/** The subjects and every workspace they depend on, at any depth, in the order they are reached. */
const reachedFrom = (
  packages: ReadonlyArray<AffectsPackage>,
  names: ReadonlyArray<string>,
  from: ReadonlyArray<string>
): ReadonlyArray<string> => {
  const next = A.dedupe([
    ...from,
    ...A.flatMap(
      A.filter(packages, (pkg) => A.contains(from, pkg.name)),
      (pkg: AffectsPackage): ReadonlyArray<string> =>
        A.filter(pkg.dependencies, (dependency) => A.contains(names, dependency))
    )
  ])
  return next.length === from.length ? from : reachedFrom(packages, names, next)
}

/** "1 file", "2 files". */
const files = (count: number): string => `${count} changed file${count === 1 ? "" : "s"}`

/** Selects the job when a changed file reaches its subjects; a subject no workspace is named runs it and says so. */
export const affectsVerdict = (input: AffectsInput): AffectsVerdict => {
  const names = A.map(input.packages, (pkg) => pkg.name)
  const unknownSubjects = A.filter(input.subjects, (subject) => !A.contains(names, subject))
  const reached = reachedFrom(
    input.packages,
    names,
    A.filter(input.subjects, (subject) => A.contains(names, subject))
  )
  const matches = A.flatMap(input.changedFiles, (file): ReadonlyArray<AffectsMatch> => {
    const shared = A.findFirst(everyInstallReads, (path) =>
      Str.endsWith("/")(path) ? Str.startsWith(path)(file) : file === path
    )
    return O.match(shared, {
      onSome: (path) => [AffectsMatch.make({ file, why: `every install reads ${path}` })],
      onNone: () =>
        O.match(
          O.filter(owner(input.packages, file), (pkg) => A.contains(reached, pkg.name)),
          {
            onNone: () => [],
            onSome: (pkg) => [
              AffectsMatch.make({
                file,
                why: A.contains(input.subjects, pkg.name)
                  ? `${pkg.name}, a subject`
                  : `${pkg.name}, which a subject depends on`
              })
            ]
          }
        )
    })
  })
  const shortBase = Str.slice(0, 8)(input.base)
  const unknown = A.isReadonlyArrayNonEmpty(unknownSubjects)
  const sentence = unknown
    ? `runs: no workspace is named ${A.join(unknownSubjects, ", ")}, so what reaches the job cannot be told; name the subjects again.`
    : O.match(A.head(matches), {
        onSome: (first) =>
          `runs: ${matches.length} of ${files(input.changedFiles.length)} since ${shortBase} reach it, first ${first.file} (${first.why}).`,
        onNone: () =>
          `skips: none of ${files(input.changedFiles.length)} since ${shortBase} is in the ${reached.length} workspaces it reaches or in what every install reads.`
      })
  return AffectsVerdict.make({
    run: unknown || A.isReadonlyArrayNonEmpty(matches),
    unknownSubjects,
    reached,
    matches,
    sentence
  })
}
