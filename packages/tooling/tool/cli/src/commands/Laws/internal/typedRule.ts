/**
 * Type-aware oxlint rules run as a law, for every law that holds such rules with nothing turned off (`deprecated-apis`
 * and `misused-spread` one each, `typed-lint` several in one run): its profile read as those rules as errors, oxlint
 * run on the files the way every typed law runs it, and each comment in those files that would turn a rule off.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import type { Line } from "../../../Report.schema.ts"
import { err } from "../../../Report.schema.ts"
import { CodeFile, collapsedLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { silencingsIn } from "./directives.ts"
import { committedFiles, isBombadilSpec, silencedCase, unlistedCase } from "./listed.ts"
import { oxlintReport } from "./oxlintReport.ts"

/**
 * The profile as it must be: one plugin, every category off and its rules each an error, with nothing that turns a
 * rule off or leaves a file out. That its rules are the law's rules is read after the decode.
 */
// literal-case: oxlint's own configuration words (rule levels, options, plugins, globs), as its profile holds them
class OneRuleProfile extends S.Opaque<OneRuleProfile, { readonly brand: unique symbol }>()(
  S.Struct({
    $schema: S.optionalKey(S.String).pipe(S.annotateKey({ description: "oxlint's own schema, for an editor" })),
    // literal-case: oxlint configuration value
    plugins: S.Tuple([S.Literal("typescript")]).pipe(S.annotateKey({ description: "The one plugin the rule is in" })),
    options: S.Struct({
      typeAware: S.Literal(true).pipe(S.annotateKey({ description: "The rule reads types" }))
    }).pipe(S.annotateKey({ description: "How oxlint runs" })),
    // literal-case: oxlint configuration value
    categories: S.Record(S.String, S.Literal("off")).pipe(
      S.annotateKey({ description: "Every category of other rules, off" })
    ),
    // literal-case: oxlint configuration value
    rules: S.Record(S.String, S.Literal("error")).pipe(S.annotateKey({ description: "The rules, each an error" }))
  }).pipe($I.annotate("OneRuleProfile", { description: "A typed law's profile: one rule, an error, no exception" }))
) {
  static readonly FromJson = S.fromJsonString(OneRuleProfile).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/**
 * Where a profile is not the law's rules as errors and nothing else, in words, or none when it is: a profile that
 * leaves a file out or turns a rule off answers nothing about the files, so a law reads it first.
 *
 * @category programs
 */
export const loosenedProfile = Effect.fn("TypedRule.loosenedProfile")(function* (input: {
  /** The profile, from the root. */
  readonly profile: string
  /** The rules it holds, as oxlint names them: `typescript/no-deprecated`. */
  readonly rules: A.NonEmptyReadonlyArray<string>
}): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const written = yield* repo.text(repo.join(repo.root, input.profile))
  return yield* OneRuleProfile.FromJson.decodeEffect(written, { onExcessProperty: "error", errors: "all" }).pipe(
    Effect.map(({ rules }) =>
      A.length(R.keys(rules)) === A.length(input.rules) && A.every(input.rules, (rule) => R.has(rules, rule))
        ? O.none<string>()
        : O.some(`its rules are not ${A.join(input.rules, ", ")} alone`)
    ),
    Effect.catch((cause) => Effect.succeedSome(collapsedLine(cause.message)))
  )
})

/**
 * The files a typed law reads, or why it reads none: a loosened profile first, then git's committed code files outside
 * the folders left out.
 *
 * **Details**
 *
 * A profile that leaves a file out or turns the rule off answers nothing about the files, so it is read first and
 * named by `loosened`; files git could not list are named by `unlisted`. Each is the law's own finding, so the law
 * returns it as it stands.
 *
 * @category programs
 */
export const typedRuleFiles = Effect.fn("TypedRule.files")(function* <Finding>(input: {
  /** The profile, from the root. */
  readonly profile: string
  /** The rules it holds, as oxlint names them. */
  readonly rules: A.NonEmptyReadonlyArray<string>
  /** The folders not read, each from the root with its closing slash. */
  readonly leftOut: ReadonlyArray<string>
  /** The law's finding for a loosened profile. */
  readonly loosened: (why: string) => Finding
  /** The law's finding for files git could not list. */
  readonly unlisted: (why: string) => Finding
}): Effect.fn.Return<Result.Result<ReadonlyArray<string>, Finding>, RepoError, Repo> {
  const loosened = yield* loosenedProfile({ profile: input.profile, rules: input.rules })
  if (O.isSome(loosened)) return Result.fail(input.loosened(loosened.value))
  // Every file, each ended by a zero byte: with no `-z` git quotes a name that has a letter outside ASCII, and a
  // quoted name is no file. No pathspec either: a code file in a folder nobody thought of is still listed.
  const listed = yield* committedFiles(
    (file) =>
      CodeFile.is(file) && !isBombadilSpec(file) && !A.some(input.leftOut, (folder) => Str.startsWith(folder)(file))
  )
  return Result.mapError(listed, input.unlisted)
})

/**
 * The cases every typed law answers with beside its own: files git could not list, files oxlint was handed but did not
 * read, a profile loosened past the law's rules, and a comment that turns a rule off.
 *
 * @category constructors
 */
export const typedRuleCases = () => ({
  Unlisted: unlistedCase(),
  Unread: {
    listed: S.Int.pipe(S.annotateKey({ description: "How many files git would commit" })),
    read: S.Int.pipe(S.annotateKey({ description: "How many of them oxlint read" }))
  },
  Loosened: {
    why: S.String.pipe(S.annotateKey({ description: "Where the profile is not the law's rules as errors" }))
  },
  Silenced: silencedCase()
})

/**
 * The lines of the findings every typed law has: a use of the rule, files git could not list, and files oxlint was
 * handed but did not read, each refusal written through the law's own `fail`.
 *
 * @category formatting
 */
export const typedRuleSentences = (fail: (message: string) => Line) => {
  const At = ({ note, place }: { readonly note: string; readonly place: string }): Line => err(`${place}  ${note}`)
  const Unlisted = ({ why }: { readonly why: string }): Line =>
    fail(`git could not list the files, so none was checked: ${why}`)
  const Unread = ({ listed, read }: { readonly listed: number; readonly read: number }): Line =>
    fail(`oxlint read ${read} of the ${listed} files it was handed: none may be passed over`)
  return { At, Unlisted, Unread }
}

/**
 * One finding of the rule: where it is and what oxlint says of it.
 *
 * @category models
 */
export interface TypedRuleUse {
  /** The rule, as a profile names it (`typescript/no-base-to-string`); empty for a finding that is no rule's. */
  readonly rule: string
  /** The file, line and column, as file:line:column; the file alone for a finding on a whole file. */
  readonly place: string
  /** oxlint's message, on one line. */
  readonly note: string
}

/**
 * What oxlint found with a profile and how many of the files it was handed it read.
 *
 * @category models
 */
export interface TypedRuleReport {
  /** How many files oxlint read: fewer than it was handed is a file passed over. */
  readonly read: number
  /** Each finding, in oxlint's order. */
  readonly uses: ReadonlyArray<TypedRuleUse>
}

/** A rule as oxlint's report names it, `typescript(no-base-to-string)`, as a profile names it. */
const profileName = (code: string): string => Str.replace(/^([\w-]+)\((.+)\)$/, "$1/$2")(code)

/**
 * Runs oxlint with a profile over the files, the way every typed law runs it: no nested config, its JSON report, and
 * the engine `tsrs-lint` reads types with. oxlint exits 1 when it found something; its report is still there.
 *
 * @category programs
 */
export const typedRuleReport = Effect.fn("TypedRule.report")(function* (input: {
  /** The profile, from the root. */
  readonly profile: string
  /** The files, from the root. */
  readonly files: ReadonlyArray<string>
}): Effect.fn.Return<TypedRuleReport, RepoError, Repo> {
  const repo = yield* Repo
  const tool = (name: string) => repo.join(repo.root, "node_modules", ".bin", name)
  const oxlint = tool("oxlint")
  const answer = yield* repo.run(
    oxlint,
    ["--config", repo.join(repo.root, input.profile), "--disable-nested-config", "--format", "json", ...input.files],
    { env: { OXLINT_TSGOLINT_PATH: tool("tsrs-lint"), TSRS_FAST: "0" } }
  )
  const report = yield* S.decodeEffect(oxlintReport(repo.root))(answer.stdout).pipe(
    Effect.mapError(() =>
      RepoError.make({
        path: oxlint,
        message: `${oxlint} gave no report (exit ${answer.code}): ${Str.trim(`${answer.stdout}${answer.stderr}`)}`
      })
    )
  )
  return {
    read: report.number_of_files,
    uses: A.map(report.diagnostics, (diagnostic) => ({
      rule: O.match(diagnostic.code, { onNone: () => "", onSome: profileName }),
      place: A.match(diagnostic.labels, {
        onEmpty: () => diagnostic.filename,
        onNonEmpty: ([first]) => `${diagnostic.filename}:${first.span.line}:${first.span.column}`
      }),
      // A note as one line: its own line breaks and double spaces are the source comment's.
      note: collapsedLine(diagnostic.message)
    }))
  }
})

/**
 * One comment that turns a rule off, in a file oxlint is handed: it would drop the finding without a word.
 *
 * @category models
 */
export interface TypedRuleSilencing {
  /** The file and line of the comment, as file:line. */
  readonly place: string
  /** The comment's directive, as written. */
  readonly directive: string
}

/**
 * Each comment in the files that turns a rule off, by `silences` (`directives.ts`'s `silencedBy`).
 *
 * @category programs
 */
export const typedRuleSilencings = Effect.fn("TypedRule.silencings")(function* (input: {
  /** The files, from the root. */
  readonly files: ReadonlyArray<string>
  /** Whether a directive's rules turn one of the law's rules off. */
  readonly silences: (rules: ReadonlyArray<string>) => boolean
}): Effect.fn.Return<ReadonlyArray<TypedRuleSilencing>, RepoError, Repo> {
  return yield* silencingsIn({ files: input.files, silences: input.silences, silenced: identity })
})

/**
 * What a typed law reads of its files: oxlint's report, the comments that turn a rule off, and how many files oxlint
 * passed over, none when it read them all.
 *
 * @category models
 */
export interface TypedRuleRead {
  /** What oxlint found and how many files it read. */
  readonly report: TypedRuleReport
  /** Each comment in the files that turns a rule off. */
  readonly comments: ReadonlyArray<TypedRuleSilencing>
  /** How many files were handed to oxlint and how many it read, when it read fewer. */
  readonly unread: O.Option<{ readonly listed: number; readonly read: number }>
}

/**
 * Runs oxlint with a profile over the files and reads the comments in them that turn a rule off, side by side, the way
 * every typed law reads its files.
 *
 * @category programs
 */
export const typedRuleRead = Effect.fn("TypedRule.read")(function* (input: {
  /** The profile, from the root. */
  readonly profile: string
  /** The files, from the root. */
  readonly files: ReadonlyArray<string>
  /** Whether a directive's rules turn one of the law's rules off. */
  readonly silences: (rules: ReadonlyArray<string>) => boolean
}): Effect.fn.Return<TypedRuleRead, RepoError, Repo> {
  const [report, comments] = yield* Effect.all(
    [
      typedRuleReport({ profile: input.profile, files: input.files }),
      typedRuleSilencings({ files: input.files, silences: input.silences })
    ],
    { concurrency: "unbounded" }
  )
  const listed = A.length(input.files)
  return {
    report,
    comments,
    unread: report.read === listed ? O.none() : O.some({ listed, read: report.read })
  }
})
