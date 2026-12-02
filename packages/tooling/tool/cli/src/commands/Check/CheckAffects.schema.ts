/**
 * Whether a change can reach a job's subjects: a file of one of the named workspaces, of a workspace they depend on
 * at any depth, or a path on the always-run list (`CheckProfile.schema.ts`; goals/repository-acceptance, step 4;
 * Benjamin, 2026-11-29: "On relevant pull requests").
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { alwaysRunMatch, alwaysRunWhy, ownerOf, reachedFrom } from "./CheckProfile.schema.ts"

const $I = $RepoCliId.create("commands/Check/CheckAffects.schema")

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

const subjectsKey = S.Array(S.String).pipe(
  S.annotateKey({ description: "The subjects and every workspace they depend on, at any depth" })
)
const changedKey = S.Int.pipe(S.annotateKey({ description: "How many files changed since the base" }))
const sinceKey = S.String.pipe(S.annotateKey({ description: "The base commit, shortened to eight characters" }))

/**
 * The answer: the job runs because a subject names no workspace, runs because a changed file reaches it, or skips.
 * Whether it runs and the sentence it prints are read from the case (`affectsRun`, `affectsSentence`).
 *
 * @category schemas
 */
export const AffectsVerdict = S.TaggedUnion({
  UnknownSubjects: {
    subjects: S.NonEmptyArray(S.String).pipe(
      S.annotateKey({ description: "Subjects no workspace is named: the selection cannot be trusted" })
    ),
    matches: S.Array(AffectsMatch).pipe(S.annotateKey({ description: "Each changed file that selects the job" }))
  },
  Reached: {
    reached: subjectsKey,
    matches: S.NonEmptyArray(AffectsMatch).pipe(
      S.annotateKey({ description: "Each changed file that selects the job, at least one" })
    ),
    changed: changedKey,
    since: sinceKey
  },
  Skips: {
    reached: subjectsKey,
    changed: changedKey,
    since: sinceKey
  }
}).pipe($I.annoteSchema("AffectsVerdict", { description: "Whether a change selects a job" }))

/** The decoded value of `AffectsVerdict`. */
export type AffectsVerdict = typeof AffectsVerdict.Type

/** The encoded value of `AffectsVerdict` and of each member, written out. */
export declare namespace AffectsVerdict {
  export type UnknownSubjects = Extract<AffectsVerdict, { readonly _tag: "UnknownSubjects" }>
  export namespace UnknownSubjects {
    export interface Encoded {
      readonly _tag: "UnknownSubjects"
      readonly subjects: A.NonEmptyReadonlyArray<string>
      readonly matches: ReadonlyArray<AffectsMatch.Encoded>
    }
  }
  export type Reached = Extract<AffectsVerdict, { readonly _tag: "Reached" }>
  export namespace Reached {
    export interface Encoded {
      readonly _tag: "Reached"
      readonly reached: ReadonlyArray<string>
      readonly matches: A.NonEmptyReadonlyArray<AffectsMatch.Encoded>
      readonly changed: number
      readonly since: string
    }
  }
  export type Skips = Extract<AffectsVerdict, { readonly _tag: "Skips" }>
  export namespace Skips {
    export interface Encoded {
      readonly _tag: "Skips"
      readonly reached: ReadonlyArray<string>
      readonly changed: number
      readonly since: string
    }
  }
  export type Encoded = UnknownSubjects.Encoded | Reached.Encoded | Skips.Encoded
}

/** "1 file", "2 files". */
const files = (count: number): string => `${count} changed file${count === 1 ? "" : "s"}`

/** True when the job runs: a subject names no workspace, or a changed file reaches it. */
export const affectsRun: (verdict: AffectsVerdict) => boolean = AffectsVerdict.match({
  UnknownSubjects: () => true,
  Reached: () => true,
  Skips: () => false
})

/** What the job prints before it runs or skips. */
export const affectsSentence: (verdict: AffectsVerdict) => string = AffectsVerdict.match({
  UnknownSubjects: ({ subjects }) =>
    `runs: no workspace is named ${A.join(subjects, ", ")}, so what reaches the job cannot be told; name the subjects again.`,
  Reached: ({ matches, changed, since }) =>
    `runs: ${matches.length} of ${files(changed)} since ${since} reach it, first ${matches[0].file} (${matches[0].why}).`,
  Skips: ({ reached, changed, since }) =>
    `skips: none of ${files(changed)} since ${since} is in the ${reached.length} workspaces it reaches or on the always-run list.`
})

/** Selects the job when a changed file reaches its subjects; a subject no workspace is named runs it and says so. */
export const affectsVerdict = (input: AffectsInput): AffectsVerdict => {
  const names = A.map(input.packages, (pkg) => pkg.name)
  const unknownSubjects = A.filter(input.subjects, (subject) => !A.contains(names, subject))
  const reached = reachedFrom(input.packages)(A.filter(input.subjects, (subject) => A.contains(names, subject)))
  const matches = A.flatMap(input.changedFiles, (file): ReadonlyArray<AffectsMatch> =>
    O.match(alwaysRunMatch(file), {
      onSome: (entry) => [
        AffectsMatch.make({
          file,
          why: alwaysRunWhy(entry)
        })
      ],
      onNone: () =>
        O.match(
          O.filter(ownerOf(input.packages)(file), (pkg) => A.contains(reached, pkg.name)),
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
  )
  const changed = input.changedFiles.length
  const since = Str.slice(0, 8)(input.base)
  return A.isReadonlyArrayNonEmpty(unknownSubjects)
    ? AffectsVerdict.cases.UnknownSubjects.make({ subjects: unknownSubjects, matches })
    : A.match(matches, {
        onEmpty: () => AffectsVerdict.cases.Skips.make({ reached, changed, since }),
        onNonEmpty: (some) => AffectsVerdict.cases.Reached.make({ reached, matches: some, changed, since })
      })
}
