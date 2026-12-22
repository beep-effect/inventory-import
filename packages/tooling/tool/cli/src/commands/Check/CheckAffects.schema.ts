/**
 * Determines whether a change affects a job. A change to a selected workspace, any transitive dependency
 * or an always-run path selects that job.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { ProfilePackage, alwaysRunMatch, alwaysRunWhy, lockfile, ownerOf, reachedFrom } from "./CheckProfile.schema.ts"

/**
 * A change and the job it may select
 *
 * **Details**
 *
 * Everything the selection needs, read from git and the manifests.
 *
 * @see {@link AffectsInput.Encoded} for fields such as `base` and `subjects`
 * @see {@link AffectsVerdict} for the selection produced from these inputs
 * @category models
 */
export class AffectsInput extends S.Opaque<AffectsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.NonEmptyString.pipe(S.annotateKey({ description: "The commit the change is compared with" })),
    subjects: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The workspaces the job exercises" })),
    packages: S.Array(ProfilePackage).pipe(S.annotateKey({ description: "Every workspace, as the profile reads it" })),
    changedFiles: S.Array(S.String).pipe(
      S.annotateKey({ description: "Paths changed since the base, from the repository's root" })
    )
  }).pipe($I.annotate("AffectsInput", { description: "A change and the job it may select" }))
) {
  static readonly is = S.is(AffectsInput)
}

export declare namespace AffectsInput {
  /**
   * The encoded value of `AffectsInput`, written out.
   *
   * @see {@link AffectsInput} for the schema that checks fields such as `base` and `subjects`
   * @category models
   */
  export interface Encoded {
    readonly base: string
    readonly subjects: ReadonlyArray<string>
    readonly packages: ReadonlyArray<ProfilePackage.Encoded>
    readonly changedFiles: ReadonlyArray<string>
  }
}

/**
 * A changed file that reaches the job
 *
 * **Details**
 *
 * One changed file that selects the job, and why.
 *
 * @see {@link AffectsMatch.Encoded} for the `file` and `why` fields
 * @category models
 */
export class AffectsMatch extends S.Opaque<AffectsMatch, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The changed path" })),
    why: S.String.pipe(S.annotateKey({ description: "The subject or shared file it reaches, in words" }))
  }).pipe($I.annotate("AffectsMatch", { description: "A changed file that reaches the job" }))
) {
  static readonly is = S.is(AffectsMatch)
}

export declare namespace AffectsMatch {
  /**
   * The encoded value of `AffectsMatch`, written out.
   *
   * @see {@link AffectsMatch} for the schema that checks the `file` and `why` fields
   * @category models
   */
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
 * Whether a change selects a job
 *
 * **Details**
 *
 * The answer: the job runs because a subject names no workspace, runs because a changed file reaches it, or skips.
 * Whether it runs and the sentence it prints are read from the case (`affectsRun`, `affectsSentence`).
 *
 * @see {@link AffectsVerdict.Encoded} for the input alternatives including `UnknownSubjects.Encoded` and `Reached.Encoded`
 * @category models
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
}).pipe(
  $I.annotate("AffectsVerdict", { description: "Whether a change selects a job" }),
  withStatics((schema) => ({
    is: S.is(schema)
  })),
  withStatics((schema) => ({
    /** True when the job runs: a subject names no workspace, or a changed file reaches it. */
    affectsRun: schema.match({
      UnknownSubjects: () => true,
      Reached: () => true,
      Skips: () => false
    }),
    /** What the job prints before it runs or skips. */
    affectsSentence: schema.match({
      UnknownSubjects: ({ subjects }) =>
        `runs: no workspace is named ${A.join(subjects, ", ")}, so what reaches the job cannot be told; name the subjects again.`,
      Reached: ({ matches, changed, since }) =>
        `runs: ${matches.length} of ${files(changed)} since ${since} reach it, first ${matches[0].file} (${matches[0].why}).`,
      Skips: ({ reached, changed, since }) =>
        `skips: none of ${files(changed)} since ${since} is in the ${reached.length} workspaces it reaches or on the always-run list.`
    })
  }))
)

export type AffectsVerdict = typeof AffectsVerdict.Type

export declare namespace AffectsVerdict {
  /**
   * Narrows `AffectsVerdict` to records whose `_tag` is `"UnknownSubjects"`.
   *
   * @category models
   */
  export type UnknownSubjects = Extract<AffectsVerdict, { readonly _tag: "UnknownSubjects" }>
  /**
   * The wire representation of the `UnknownSubjects` case of `AffectsVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownSubjects {
    /**
     * The `UnknownSubjects` case of `AffectsVerdict` in its serialized form, with `subjects`, `matches`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownSubjects"
      readonly subjects: A.NonEmptyReadonlyArray<string>
      readonly matches: ReadonlyArray<AffectsMatch.Encoded>
    }
  }
  /**
   * Narrows `AffectsVerdict` to records whose `_tag` is `"Reached"`.
   *
   * @category models
   */
  export type Reached = Extract<AffectsVerdict, { readonly _tag: "Reached" }>
  /**
   * The wire representation of the `Reached` case of `AffectsVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Reached {
    /**
     * The `Reached` case of `AffectsVerdict` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reached"
      readonly reached: ReadonlyArray<string>
      readonly matches: A.NonEmptyReadonlyArray<AffectsMatch.Encoded>
      readonly changed: number
      readonly since: string
    }
  }
  /**
   * Narrows `AffectsVerdict` to records whose `_tag` is `"Skips"`.
   *
   * @category models
   */
  export type Skips = Extract<AffectsVerdict, { readonly _tag: "Skips" }>
  /**
   * The wire representation of the `Skips` case of `AffectsVerdict` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Skips {
    /**
     * The `Skips` case of `AffectsVerdict` in its serialized form, with `reached`, `changed`, `since`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Skips"
      readonly reached: ReadonlyArray<string>
      readonly changed: number
      readonly since: string
    }
  }
  /**
   * The encoded form accepted by the `AffectsVerdict` schema.
   *
   * @see {@link AffectsVerdict} for the schema that distinguishes the cases including `UnknownSubjects.Encoded` and `Reached.Encoded`
   * @category models
   */
  export type Encoded = UnknownSubjects.Encoded | Reached.Encoded | Skips.Encoded
}

/** "1 file", "2 files". */
const files = (count: number): string => `${count} changed file${count === 1 ? "" : "s"}`

/**
 * Selects the job when a changed file reaches its subjects; a subject no workspace is named runs it and says so.
 *
 * @category constructors
 */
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
        file === lockfile
          ? [
              AffectsMatch.make({
                file,
                why: `every install reads ${lockfile}, and this command does not read what it reaches`
              })
            ]
          : ownerOf(input.packages)(file).pipe(
              O.filter((pkg) => A.contains(reached, pkg.name)),
              O.match({
                onNone: () => [],
                onSome: (pkg) => [
                  AffectsMatch.make({
                    file,
                    why: A.contains(input.subjects, pkg.name)
                      ? `${pkg.name}, a subject`
                      : `${pkg.name}, which a subject depends on`
                  })
                ]
              })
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
