/**
 * One type-aware oxlint rule run as a law, for every law that holds one such rule with nothing turned off
 * (`deprecated-apis`, `misused-spread`): its profile read as that one rule as an error, oxlint run on the files the way
 * every typed law runs it, and each comment in those files that would turn the rule off.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { collapsedLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { silencings } from "./directives.ts"
import { oxlintReport } from "./oxlintReport.ts"

/**
 * The profile as it must be: one plugin, every category off and its rules each an error, with nothing that turns a
 * rule off or leaves a file out. That its rules are the law's one rule is read after the decode.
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
 * Where a profile is not the one rule as an error and nothing else, in words, or none when it is: a profile that leaves
 * a file out or turns the rule off answers nothing about the files, so a law reads it first.
 *
 * @category programs
 */
export const loosenedProfile = Effect.fn("TypedRule.loosenedProfile")(function* (input: {
  /** The profile, from the root. */
  readonly profile: string
  /** The one rule it holds, as oxlint names it: `typescript/no-deprecated`. */
  readonly rule: string
}): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const written = yield* repo.text(repo.join(repo.root, input.profile))
  return yield* OneRuleProfile.FromJson.decodeEffect(written, { onExcessProperty: "error", errors: "all" }).pipe(
    Effect.map(({ rules }) =>
      A.length(R.keys(rules)) === 1 && R.has(rules, input.rule)
        ? O.none<string>()
        : O.some(`its rules are not ${input.rule} alone`)
    ),
    Effect.catch((cause) => Effect.succeedSome(collapsedLine(cause.message)))
  )
})

/**
 * One finding of the rule: where it is and what oxlint says of it.
 *
 * @category models
 */
export interface TypedRuleUse {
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
 * One comment that turns the rule off, in a file oxlint is handed: it would drop the finding without a word.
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
 * Each comment in the files that turns the rule off, by `silences` (`directives.ts`'s `silencedBy`).
 *
 * @category programs
 */
export const typedRuleSilencings = Effect.fn("TypedRule.silencings")(function* (input: {
  /** The files, from the root. */
  readonly files: ReadonlyArray<string>
  /** Whether a directive's rules turn this rule off. */
  readonly silences: (rules: ReadonlyArray<string>) => boolean
}): Effect.fn.Return<ReadonlyArray<TypedRuleSilencing>, RepoError, Repo> {
  const repo = yield* Repo
  const found = yield* Effect.forEach(
    input.files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) =>
        A.map(silencings({ text, silences: input.silences }), ({ directive, line }) => ({
          place: `${file}:${line}`,
          directive
        }))
      ),
    { concurrency: 16 }
  )
  return A.flatten(found)
})
