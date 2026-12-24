/**
 * Every TypeScript project that compiles files is named in `typeAware.projects` of `.fallowrc.jsonc`, and the list
 * names nothing else. fallow takes the list as plain paths, not globs, and it counts a
 * candidate in a file no listed project holds as `no-project`, which fails nothing: without this law a new package's
 * tsconfig would take its files out of the type-aware pass in silence.
 *
 * **Details**
 *
 * A project is a `tsconfig.json` or `tsconfig.<name>.json` git would commit. It compiles nothing when it is a profile
 * the others extend (`tsconfig.base.json`) or when it only references other projects (`"files": []` and no
 * `include`). One in a folder fallow's own `ignorePatterns` leaves out (`<folder>/**`) is not fallow's to check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { committedFiles } from "./internal/listed.ts"

const configFile = ".fallowrc.jsonc"

/**
 * The folders fallow leaves out and the projects its type-aware pass checks
 *
 * **Details**
 *
 * The parts of `.fallowrc.jsonc` this law reads.
 *
 * @see {@link FallowConfig.Encoded} for the `ignorePatterns` and `typeAware` fields
 * @category models
 */
export class FallowConfig extends S.Class<FallowConfig, { readonly brand: unique symbol }>($I.id("FallowConfig"))(
  {
    ignorePatterns: S.Array(S.String).pipe(
      S.annotateKey({ description: "The paths fallow leaves out, as globs from the root" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    typeAware: S.Struct({
      projects: S.Array(S.String).pipe(
        S.annotateKey({ description: "The tsconfig files the type-aware pass checks, each a path from the root" }),
        S.withDecodingDefaultTypeKey(Effect.succeed([]))
      )
    }).pipe(
      S.annotateKey({ description: "How fallow's type-aware pass is run" }),
      S.withDecodingDefaultTypeKey(Effect.succeed({ projects: [] }))
    )
  },
  {
    description: "The folders fallow leaves out and the projects its type-aware pass checks"
  }
) {}

export declare namespace FallowConfig {
  /**
   * `FallowConfig` as the file writes it.
   *
   * @see {@link FallowConfig} for the schema that checks the `ignorePatterns` and `typeAware` fields
   * @category models
   */
  export interface Encoded {
    readonly ignorePatterns?: ReadonlyArray<string>
    readonly typeAware?: { readonly projects?: ReadonlyArray<string> }
  }
}

/**
 * Which files a tsconfig compiles, as far as telling it compiles none
 *
 * **Details**
 *
 * The parts of a tsconfig that say whether it compiles files of its own.
 *
 * @see {@link ProjectFiles.Encoded} for the `files` and `include` fields
 * @category models
 */
export class ProjectFiles extends S.Class<ProjectFiles, { readonly brand: unique symbol }>($I.id("ProjectFiles"))(
  {
    files: S.String.pipe(
      S.Array,
      S.OptionFromOptionalKey,
      S.annotateKey({ description: "The files it names; an empty list with no include names only its references" })
    ),
    include: S.String.pipe(
      S.Array,
      S.OptionFromOptionalKey,
      S.annotateKey({ description: "The globs of the files it compiles" })
    )
  },
  { description: "Which files a tsconfig compiles, as far as telling it compiles none" }
) {
  /** Whether the project compiles nothing: an empty `files` and no `include` name only its references. */
  static readonly onlyReferences = (project: ProjectFiles): boolean =>
    O.exists(project.files, A.isReadonlyArrayEmpty) && O.isNone(project.include)
}

export declare namespace ProjectFiles {
  /**
   * `ProjectFiles` as a tsconfig writes it.
   *
   * @see {@link ProjectFiles} for the schema that checks the `files` and `include` fields
   * @category models
   */
  export interface Encoded {
    readonly files?: ReadonlyArray<string>
    readonly include?: ReadonlyArray<string>
  }
}

/**
 * Every TypeScript project that compiles files named for fallow's type-aware pass, or what is wrong
 *
 * **Details**
 *
 * What `laws fallow-projects` finds: every project that compiles files named, or a refusal and each one wrong.
 *
 * @see {@link FallowProjectsFinding.Encoded} for the cases tagged `Named` and `Refused` among others
 * @category models
 */
export const FallowProjectsFinding = S.TaggedUnion({
  Named: {
    count: S.Int.pipe(S.annotateKey({ description: "How many projects compile files, each named in the list" }))
  },
  Refused: {},
  Unlisted: { why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" })) },
  Missing: {
    config: S.String.pipe(S.annotateKey({ description: "The tsconfig that compiles files, from the root" }))
  },
  Unknown: {
    config: S.String.pipe(S.annotateKey({ description: "The path the list names, from the root" }))
  }
}).pipe(
  $I.annotate("FallowProjectsFinding", {
    description: "Every TypeScript project that compiles files named for fallow's type-aware pass, or what is wrong"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    fallowProjectsSentence: schema.match({
      Named: ({ count }) =>
        out(
          `fallow-projects:check OK  the ${count} TypeScript projects that compile files are each named in typeAware.projects of ${configFile}`
        ),
      Refused: () => err(`fallow-projects:check FAIL  typeAware.projects in ${configFile}:`),
      Unlisted: ({ why }) => err(`  git could not list the files: ${why}`),
      Missing: ({ config }) =>
        err(
          `  ${config} compiles files and is not named: add it, or the type-aware pass reports its files as no-project`
        ),
      Unknown: ({ config }) =>
        err(`  ${config} is named and is no tsconfig git would commit that compiles files: take it out`)
    })
  }))
)

export type FallowProjectsFinding = typeof FallowProjectsFinding.Type
export declare namespace FallowProjectsFinding {
  /**
   * `FallowProjectsFinding` encoded.
   *
   * @see {@link FallowProjectsFinding} for the schema that checks the cases tagged `Named` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Named"; readonly count: number }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "Missing"; readonly config: string }
    | { readonly _tag: "Unknown"; readonly config: string }
}

const isProjectName = (file: string) => /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/.test(file)
const isProfile = (file: string) => /(?:^|\/)tsconfig\.base\.json$/.test(file)

/** A `<folder>/**` pattern, read as the folder it leaves out with its closing slash. */
const FolderGlob = S.String.check(S.isPattern(/^.+\/\*\*$/)).pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((pattern: string) => Str.slice(0, -2)(pattern)),
    encode: SchemaGetter.transform((folder: string) => `${folder}**`)
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

// The folders `<folder>/**` patterns leave out, each with its closing slash.
const ignoredFolders = (patterns: ReadonlyArray<string>) =>
  A.filterMap(
    patterns,
    Filter.fromPredicateOption((pattern) => FolderGlob.decodeOption(pattern))
  )

/**
 * Compares the projects git would commit that compile files with the list the type-aware pass reads.
 *
 * @category programs
 */
export const fallowProjects = Effect.fn("FallowProjects.fallowProjects")(function* (): Effect.fn.Return<
  ReadonlyArray<FallowProjectsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const configText = yield* repo.text(repo.join(repo.root, configFile))
  const config = yield* decodeJsonc(FallowConfig)(configFile, configText)
  const named = config.typeAware.projects
  const ignored = ignoredFolders(config.ignorePatterns)
  const listed = yield* committedFiles(
    (file) => isProjectName(file) && !isProfile(file) && !A.some(ignored, (folder) => Str.startsWith(folder)(file))
  )
  if (Result.isFailure(listed)) {
    return [
      FallowProjectsFinding.cases.Refused.make({}),
      FallowProjectsFinding.cases.Unlisted.make({ why: listed.failure })
    ]
  }
  const candidates = listed.success
  const compiling = yield* Effect.filter(
    candidates,
    (file) =>
      repo.text(repo.join(repo.root, file)).pipe(
        Effect.flatMap((text) => decodeJsonc(ProjectFiles)(file, text)),
        Effect.map((project) => !ProjectFiles.onlyReferences(project))
      ),
    { concurrency: 1 }
  )
  const missing = A.map(
    A.filter(compiling, (file) => !A.contains(named, file)),
    (config) => FallowProjectsFinding.cases.Missing.make({ config })
  )
  const unknown = A.map(
    A.filter(A.dedupe(named), (file) => !A.contains(compiling, file)),
    (config) => FallowProjectsFinding.cases.Unknown.make({ config })
  )
  const problems = A.appendAll(missing, unknown)
  return A.isArrayNonEmpty(problems)
    ? A.prepend<FallowProjectsFinding, FallowProjectsFinding>(problems, FallowProjectsFinding.cases.Refused.make({}))
    : A.of<FallowProjectsFinding>(FallowProjectsFinding.cases.Named.make({ count: compiling.length }))
})
