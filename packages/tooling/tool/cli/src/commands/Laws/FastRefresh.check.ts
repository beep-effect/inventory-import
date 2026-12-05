/**
 * A file of screens exports components and nothing else, as the editor's `react(only-export-components)` warning
 * asks. Vite's fast refresh keeps a component's state across an edit only when
 * its file exports nothing but components; a file that also exports an atom, a constant or a helper reloads the page
 * and loses what the person typed. The rule is oxlint's `react/only-export-components`, an error, run over our own
 * screen code from the root (`.oxlintrc.fast-refresh.jsonc`): the app's `src/web`, and four of the five packages the
 * build names as having screens (`screenPackages` in `apps/inventory/vite.config.ts`:
 * `packages/foundation/ui-system/ui`, `packages/review`, `packages/access/web`, `packages/catalog/web`; not
 * `packages/foundation/ui-system/form`), each under `src/` (`screenFolders` in `internal/uiPackages.ts`). The rule also reads scratchpad experiment source.
 *
 * **Details**
 *
 * Not read: the registry's components and hooks under `packages/foundation/ui-system/ui/src/components/` and
 * `packages/foundation/ui-system/ui/src/hooks/`, whose exports their registry sets (a component beside its `cva`
 * variants, a hook beside its provider), which a later `shadcn add` would put back. They are skipped for this rule
 * alone: the readonly and dual laws still read those folders.
 *
 * `ledgers/fast-refresh.json` names the files that break the rule today, each with how many places, which only falls,
 * held against the files there are and against main (`internal/ledger.ts`). The profile is held as written, and a
 * comment that turns the rule off is refused.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { CodeFile, readEntries, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { silencings } from "./internal/directives.ts"
import { Standing, ledgerAgainst, ledgerShard, readLedger, standingOf, standingWords } from "./internal/ledger.ts"
import { oxlintReport } from "./internal/oxlintReport.ts"
import { fastRefreshLeftOut, isScratchSource, screenFolders } from "./internal/uiPackages.ts"

/**
 * The profile, from the root.
 *
 * @category constants
 */
export const fastRefreshProfile = ".oxlintrc.fast-refresh.jsonc"

/**
 * The ledger's file, from the root.
 *
 * @category constants
 */
export const fastRefreshLedger = ledgerShard("fast-refresh")

const isCode = S.is(CodeFile)

const isRead = (file: string): boolean =>
  isScratchSource(file) ||
  (isCode(file) &&
    A.some(screenFolders, (folder) => Str.startsWith(folder)(file)) &&
    !A.some(fastRefreshLeftOut, (folder) => Str.startsWith(folder)(file)))

/** The profile as it must be: the one rule, an error, every category of other rules off, no exception. */
// literal-case: oxlint's own configuration words (rule levels, options, plugins, globs), as its profile holds them
const Profile = S.fromJsonString(
  S.Struct({
    $schema: S.optionalKey(S.String).pipe(S.annotateKey({ description: "oxlint's own schema, for an editor" })),
    // literal-case: oxlint configuration value
    plugins: S.Tuple([S.Literal("react")]).pipe(S.annotateKey({ description: "The one plugin the rule is in" })),
    // literal-case: oxlint configuration value
    categories: S.Record(S.String, S.Literal("off")).pipe(
      S.annotateKey({ description: "Every category of other rules, off" })
    ),
    // literal-case: oxlint configuration value
    rules: S.Struct({ "react/only-export-components": S.Literal("error") }).pipe(
      S.annotateKey({ description: "The one rule, an error" })
    )
  }).pipe($I.annotate("FastRefreshProfile", { description: "The fast-refresh ban's profile, as it must be" }))
)

/** Whether a directive turns the rule off: it names it, under either plugin's spelling, or names none. */
const silences = (rules: ReadonlyArray<string>) =>
  A.isReadonlyArrayEmpty(rules) || A.some(rules, Str.endsWith("only-export-components"))

/**
 * Every file of screens exports components only, or a refusal and each place one does not
 *
 * **Details**
 *
 * What `laws fast-refresh` finds.
 *
 * @category models
 */
export const FastRefreshFinding = S.TaggedUnion({
  Clean: {},
  Refused: {
    broken: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a place breaks the rule, or only the ledger or what it reads fails" })
    )
  },
  Unreadable: {
    why: S.String.pipe(
      S.annotateKey({ description: "Why the profile, git's list or oxlint's report could not be read" })
    )
  },
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is code that breaks the rule" })
    ),
    words: S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
  },
  Silenced: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  }
}).pipe(
  $I.annotate("FastRefreshFinding", {
    description: "Every file of screens exports components only, or a refusal and each place one does not"
  })
)

export type FastRefreshFinding = typeof FastRefreshFinding.Type

export declare namespace FastRefreshFinding {
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<FastRefreshFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `FastRefreshFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"Refused"`. Read the decoded payload from `broken`.
   *
   * @category models
   */
  export type Refused = Extract<FastRefreshFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `FastRefreshFinding` in its serialized form, with `broken`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly broken: boolean
    }
  }
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"Unreadable"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unreadable = Extract<FastRefreshFinding, { readonly _tag: "Unreadable" }>
  /**
   * The wire representation of the `Unreadable` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unreadable {
    /**
     * The `Unreadable` case of `FastRefreshFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unreadable"
      readonly why: string
    }
  }
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type At = Extract<FastRefreshFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `FastRefreshFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"Standing"`.
   *
   * @category models
   */
  export type Standing = Extract<FastRefreshFinding, { readonly _tag: "Standing" }>
  /**
   * The wire representation of the `Standing` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Standing {
    /**
     * The `Standing` case of `FastRefreshFinding` in its serialized form, with `file`, `grew`, `words`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Standing"
      readonly file: string
      readonly grew: boolean
      readonly words: string
    }
  }
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"Ledger"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Ledger = Extract<FastRefreshFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `FastRefreshFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
    }
  }
  /**
   * Narrows `FastRefreshFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<FastRefreshFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `FastRefreshFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `FastRefreshFinding` in its serialized form, with `place`, `directive`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Silenced"
      readonly place: string
      readonly directive: string
    }
  }
  /**
   * The encoded form accepted by the `FastRefreshFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | Unreadable.Encoded
    | At.Encoded
    | Standing.Encoded
    | Ledger.Encoded
    | Silenced.Encoded
}

const read = `${A.join(screenFolders, ", ")} and scratchpad experiment source are read but ${A.join(fastRefreshLeftOut, " and ")}; the files in ${fastRefreshLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const fastRefreshSentence: (finding: FastRefreshFinding) => Line = FastRefreshFinding.match({
  Clean: () => out(`fast-refresh:check OK  every file of screens exports components only (${read})`),
  Refused: ({ broken }) =>
    broken
      ? err(
          `fast-refresh:check FAIL  a file of screens exports more than components. Write what each line says (${read}):`
        )
      : err(`fast-refresh:check FAIL  its ledger, or what it reads, does not hold (${read}):`),
  Unreadable: ({ why }) => err(`  ${why}`),
  At: ({ place }) =>
    err(
      `${place}  an export that is not a component: move it to a file of its own (an atom to a .atoms.ts, a helper to a .rules.ts), so fast refresh keeps the screen's state`
    ),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Silenced: ({ directive, place }) =>
    err(`${place}  a comment that turns only-export-components off (${directive}): no comment does. Remove it`)
})

/** Where oxlint finds the rule broken in `files`, or why its report could not be read. */
const placesIn = Effect.fn("FastRefresh.placesIn")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<
  Result.Result<ReadonlyArray<{ readonly file: string; readonly line: number }>, string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const oxlint = repo.join(repo.root, "node_modules", ".bin", "oxlint")
  const answer = yield* repo.run(oxlint, [
    "--config",
    repo.join(repo.root, fastRefreshProfile),
    "--disable-nested-config",
    "--format",
    "json",
    ...files
  ])
  return O.match(S.decodeOption(oxlintReport(repo.root))(answer.stdout), {
    onNone: () =>
      Result.fail(
        `oxlint gave no report (exit ${answer.code}): ${Str.takeLeft(400)(Str.trim(`${answer.stdout}${answer.stderr}`))}`
      ),
    onSome: (report) =>
      report.number_of_files === A.length(files)
        ? Result.succeed(
            A.map(report.diagnostics, (diagnostic) => ({
              file: diagnostic.filename,
              line: A.match(diagnostic.labels, { onEmpty: () => 0, onNonEmpty: ([first]) => first.span.line })
            }))
          )
        : Result.fail(
            `oxlint read ${report.number_of_files} of the ${A.length(files)} files it was handed: none may be passed over`
          )
  })
})

/**
 * Runs the rule over the screen folders, from the repository's root, and holds what it finds to the ledger.
 *
 * @category programs
 */
export const fastRefresh = Effect.fn("FastRefresh.fastRefresh")(function* (): Effect.fn.Return<
  ReadonlyArray<FastRefreshFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const refused = (problems: ReadonlyArray<FastRefreshFinding>) =>
    A.prepend<FastRefreshFinding, FastRefreshFinding>(
      problems,
      FastRefreshFinding.cases.Refused.make({
        broken: A.some(
          problems,
          (problem) =>
            FastRefreshFinding.guards.At(problem) ||
            FastRefreshFinding.guards.Silenced(problem) ||
            (FastRefreshFinding.guards.Standing(problem) && problem.grew)
        )
      })
    )
  const written = yield* repo.text(repo.join(repo.root, fastRefreshProfile))
  if (O.isNone(S.decodeOption(Profile, { onExcessProperty: "error" })(written))) {
    return refused([
      FastRefreshFinding.cases.Unreadable.make({
        why: `${fastRefreshProfile} is not the profile this law holds: the one rule, an error, every other category off`
      })
    ])
  }
  const ledger = yield* readLedger(fastRefreshLedger)
  if (Result.isFailure(ledger)) return refused([FastRefreshFinding.cases.Ledger.make({ said: ledger.failure })])
  const git = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  if (git.code !== 0) {
    const said = yield* readLine(git.stderr)
    return refused([FastRefreshFinding.cases.Unreadable.make({ why: `git could not list the files: ${said}` })])
  }
  const entries = yield* readEntries(git.stdout)
  const files = yield* Effect.filter(A.filter(entries, isRead), (file) => repo.exists(repo.join(repo.root, file)), {
    concurrency: 1
  })
  const comments = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) =>
        A.map(silencings({ text, silences }), ({ directive, line }) =>
          FastRefreshFinding.cases.Silenced.make({ place: `${file}:${line}`, directive })
        )
      ),
    { concurrency: 16 }
  )
  const places = A.isReadonlyArrayEmpty(files)
    ? Result.succeed<ReadonlyArray<{ readonly file: string; readonly line: number }>>([])
    : yield* placesIn(files)
  if (Result.isFailure(places)) return refused([FastRefreshFinding.cases.Unreadable.make({ why: places.failure })])
  const found = A.flatMap(files, (file): ReadonlyArray<FastRefreshFinding> => {
    const here = A.filter(places.success, (place) => place.file === file)
    return O.match(standingOf(ledger.success, { file, now: A.length(here) }), {
      onNone: () =>
        A.map(A.dedupe(A.map(here, ({ line }) => line)), (line) =>
          FastRefreshFinding.cases.At.make({ place: `${file}:${line}` })
        ),
      onSome: (standing) =>
        O.match(standingWords(standing, fastRefreshLedger), {
          onNone: () => [],
          onSome: (words) =>
            A.of(FastRefreshFinding.cases.Standing.make({ file, words, grew: Standing.guards.Grew(standing) }))
        })
    })
  })
  const against = yield* ledgerAgainst({ path: fastRefreshLedger, now: ledger.success, files })
  const problems = A.flatten<ReadonlyArray<ReadonlyArray<FastRefreshFinding>>>([
    A.map(against, (said) => FastRefreshFinding.cases.Ledger.make({ said })),
    A.flatten(comments),
    found
  ])
  return A.isReadonlyArrayNonEmpty(problems)
    ? refused(problems)
    : A.of<FastRefreshFinding>(FastRefreshFinding.cases.Clean.make({}))
})
