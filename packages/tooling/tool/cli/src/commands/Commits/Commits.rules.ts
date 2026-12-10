/**
 * Reads a commit's vocabulary from what it changed and what its header says: the class of each path, the change
 * classes its paths give it, the type and scope of a conventional header, the place a path or a scope names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { endingOf } from "../Laws/Kinds.schema.ts"
import type { CheckPlaces, CommitHeader, MessagedCommit, QueryFilter, RecordedCommit } from "./Commits.schema.ts"
import {
  Advances,
  ChangeClass,
  ChangeClasses,
  CommitRecord,
  ConventionalType,
  PathClass,
  QueriedCommit
} from "./Commits.schema.ts"

/** The endings of the module kinds that declare a schema a wire or a store reads. */
const schemaEndings: ReadonlyArray<string> = [
  "id",
  "value",
  "schema",
  "read",
  "payload",
  "catalog",
  "contract",
  "rejection",
  "event",
  "union",
  "sealed"
]

/** The generated pages of `docs/`, written by `beep docs` and never by hand. */
const generatedPages: ReadonlyArray<string> = ["docs/commands.md", "docs/map.md", "docs/glossary.md"]

const baseOf = (path: string): string => O.getOrElse(A.last(Str.split("/")(path)), () => path)

const startsWithAny =
  (prefixes: ReadonlyArray<string>) =>
  (path: string): boolean =>
    A.some(prefixes, (prefix) => Str.startsWith(prefix)(path))

/** Each class but the last with the test a path passes to be of it, in the order they are tried. */
const pathRules: ReadonlyArray<
  readonly [PathClass, (at: { readonly path: string; readonly base: string }) => boolean]
> = [
  [
    "Decision",
    ({ path, base }) => /(^|\/)decisions\/[^/]+\.md$/.test(path) || base === "DECISIONS.md" || base === "VERDICTS.md"
  ],
  ["Packet", ({ path }) => startsWithAny(["explorations/", "goals/"])(path)],
  [
    "Agent",
    ({ path, base }) =>
      startsWithAny([".agents/", ".claude/", ".codex/"])(path) || base === "AGENTS.md" || base === "CLAUDE.md"
  ],
  [
    "Generated",
    ({ path, base }) =>
      /(^|\/)ledgers\/[^/]+\.json$/.test(path) ||
      Str.endsWith(".lock.json")(base) ||
      A.contains(["defaults-baseline.json", "Encoded.types.test.ts"], base) ||
      Str.endsWith(".ttl")(base) ||
      A.contains(generatedPages, path)
  ],
  ["Docs", ({ base }) => /\.mdx?$/.test(base)],
  ["Scratch", ({ path }) => Str.startsWith("scratchpad/")(path)],
  ["Ci", ({ path }) => Str.startsWith(".github/")(path)],
  [
    "Dependency",
    ({ path, base }) => A.contains(["bun.lock", "package.json"], base) || startsWithAny(["patches/", "vendor/"])(path)
  ],
  [
    "Config",
    ({ base }) =>
      A.contains(["turbo.json", "lefthook.yml"], base) ||
      /^tsconfig.*\.json$/.test(base) ||
      Str.endsWith(".jsonc")(base) ||
      Str.startsWith(".")(base)
  ],
  ["Migration", ({ path }) => /(^|\/)migrations\//.test(path)],
  ["Test", ({ path, base }) => /\.test\.tsx?$/.test(base) || /(^|\/)test\//.test(path)],
  ["Ui", ({ path, base }) => /\.(tsx|css)$/.test(base) || O.contains(endingOf(path), "atoms")],
  ["Schema", ({ path }) => O.exists(endingOf(path), (ending) => A.contains(schemaEndings, ending))],
  ["Tooling", ({ path }) => startsWithAny(["packages/tooling/", "scripts/"])(path)],
  ["Source", ({ base }) => /\.(ts|mts|js|mjs|sql)$/.test(base)]
]

/**
 * The class of a changed path, the first that fits: a decision (a file of a `decisions/` folder, a `DECISIONS.md` or
 * `VERDICTS.md`), the rest of a packet (`explorations/`, `goals/`), an agent's guidance (`.agents/`, `.claude/`,
 * `.codex/`, `AGENTS.md`, `CLAUDE.md`), a generated file (a ledger, a model's lock, the defaults baseline, Turtle, a
 * generated page of `docs/`), other Markdown, the scratchpad, a CI workflow, a dependency (`bun.lock`, a
 * `package.json`, `patches/`, `vendor/`), configuration (`turbo.json`, a `tsconfig`, a JSONC or dot file), a
 * migration, a test, a screen (`.tsx`, CSS, atoms), a schema (by its module kind), the repository's tooling, other
 * source, or anything else.
 *
 * **Example** (The class of a changed path)
 *
 * ```ts
 * import { classOf } from "./Commits.rules.ts"
 *
 * classOf("explorations/identity/decisions/2026-12-03-one-composer.md") // => "Decision"
 * classOf("packages/catalog/domain/src/Item/ItemText.schema.ts") // => "Schema"
 * classOf("packages/catalog/web/src/Review.screen.tsx") // => "Ui"
 * classOf("packages/catalog/web/test/Review.screen.test.tsx") // => "Test"
 * ```
 *
 * @category getters
 */
export const classOf = (path: string): PathClass => {
  const at = { path, base: baseOf(path) }
  return A.findFirst(pathRules, ([, fits]) => fits(at)).pipe(
    O.map(([one]) => one),
    O.getOrElse((): PathClass => "Other")
  )
}

/**
 * The type, and the scope when one is written, of a conventional header; none for a subject that is not one.
 *
 * **Example** (The type and scope of a header)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { headerOf } from "./Commits.rules.ts"
 *
 * headerOf("fix(catalog-domain): a rule") // => O.some(["fix", O.some("catalog-domain")] as const)
 * ```
 *
 * @category getters
 */
export const headerOf = (subject: string): O.Option<readonly [type: string, scope: O.Option<string>]> =>
  O.map(
    Str.match(/^([a-z]+)(?:\(([^)]*)\))?!?: /)(subject),
    (found) => [found[1] ?? "", O.filter(O.fromNullishOr(found[2]), Str.isNonEmpty)] as const
  )

/**
 * The place of a path: `scratch` for the scratchpad, else the workspace that holds it, named without its npm scope
 * (`catalog-domain`), else a packet (`goal:drizzle`, `exploration:identity`), `repo` for anything else, a workflow
 * included (`ci` is a kind of change, the decision "scope aliases for synonyms").
 *
 * **Example** (The place of a path)
 *
 * ```ts
 * import { placeOf } from "./Commits.rules.ts"
 *
 * const workspaces = [["packages/catalog/domain", "@inventory/catalog-domain"]] as const
 * placeOf({ path: "packages/catalog/domain/src/Item.rules.ts", workspaces }) // => "catalog-domain"
 * ```
 *
 * @category getters
 */
export const placeOf = (input: {
  readonly path: string
  readonly workspaces: ReadonlyArray<readonly [dir: string, name: string]>
}): string => {
  if (Str.startsWith("scratchpad/")(input.path)) return "scratch"
  const holding = A.filter(input.workspaces, ([dir]) => Str.startsWith(`${dir}/`)(input.path))
  const deepest = A.last(
    A.sort(
      holding,
      Order.mapInput(Order.Number, ([dir]: readonly [string, string]) => dir.length)
    )
  )
  if (O.isSome(deepest)) return O.getOrElse(A.last(Str.split("/")(deepest.value[1])), () => deepest.value[1])
  const packet = Str.match(/^(goals|explorations)\/([^/]+)\//)(input.path)
  if (O.isSome(packet)) return `${packet.value[1] === "goals" ? "goal" : "exploration"}:${packet.value[2] ?? ""}`
  return "repo"
}

/**
 * The scopes that are synonyms of a place, each with the place it names. History is read through the same table.
 */
const scopeAliases: ReadonlyArray<readonly [alias: string, place: string]> = [
  ["cli", "repo-cli"],
  ["tool", "repo-cli"],
  ["tooling", "repo-cli"],
  ["inventory", "app"],
  ["scratchpad", "scratch"]
]

/**
 * The scopes that name a kind of change, not a place: each leaves the scope for the `Change-Class` trailer.
 *
 * @category constants
 */
export const kindScopes: ReadonlyArray<string> = ["decisions", "goals", "explorations", "docs", "laws", "ci"]

/**
 * The place a written scope names, read through the alias table: `cli` names `repo-cli`, a scope with no alias names
 * itself.
 *
 * **Example** (A scope read through the alias table)
 *
 * ```ts
 * import { placeOfScope } from "./Commits.rules.ts"
 *
 * placeOfScope("tool") // => "repo-cli"
 * placeOfScope("catalog-domain") // => "catalog-domain"
 * ```
 *
 * @category getters
 */
export const placeOfScope = (scope: string): string =>
  A.findFirst(scopeAliases, ([alias]) => alias === scope).pipe(
    O.map(([, place]) => place),
    O.getOrElse(() => scope)
  )

/**
 * The change classes a commit's paths give it, each once, in the order `ChangeClass` lists them. Never
 * `doc-comment`: that one the author adds.
 *
 * **Example** (The change classes of a commit's paths)
 *
 * ```ts
 * import { changeClassesOf } from "./Commits.rules.ts"
 *
 * changeClassesOf(["bun.lock", "packages/catalog/domain/src/Item/Item.rules.ts"]) // => ["logic", "build"]
 * ```
 *
 * @category getters
 */
export const changeClassesOf = (paths: ReadonlyArray<string>): ReadonlyArray<ChangeClass> => {
  const found = A.map(paths, (path) => PathClass.changeClass(classOf(path)))
  return A.filter(ChangeClass.literals, (one) => A.contains(found, one))
}

/**
 * The steps a goal's plan numbers: the first cell of each row of its table, `4` or `3b`.
 *
 * **Example** (The steps of a plan's table)
 *
 * ```ts
 * import { stepsOf } from "./Commits.rules.ts"
 *
 * stepsOf("| # | Step |\n| --- | --- |\n| 0 | One |\n| 3b | Two |\n") // => ["0", "3b"]
 * ```
 *
 * @category getters
 */
export const stepsOf = (plan: string): ReadonlyArray<string> =>
  A.getSomes(
    A.map(Str.split("\n")(plan), (line) =>
      O.flatMap(Str.match(/^\|\s*([0-9]+[a-z]?)\s*\|/)(line), (found) => O.fromNullishOr(found[1]))
    )
  )

const typeRefusals = (header: CommitHeader): ReadonlyArray<string> =>
  O.match(header.type, {
    onNone: () => ["the header is not `type(scope): subject`"],
    onSome: (type) =>
      S.is(ConventionalType)(type)
        ? []
        : [`the type \`${type}\` is not one of ${A.join(ConventionalType.literals, ", ")}`]
  })

const scopeRefusal = (input: { readonly scope: string; readonly places: CheckPlaces }): O.Option<string> => {
  const place = placeOfScope(input.scope)
  if (A.contains(input.places.places, place) || A.contains(input.places.explorations, place)) return O.none()
  if (A.contains(kindScopes, input.scope))
    return O.some(`the scope \`${input.scope}\` is a kind of change: leave it out, the Change-Class trailer says it`)
  if (A.some(input.places.goals, (goal) => goal.slug === input.scope))
    return O.some(`the scope \`${input.scope}\` is a goal: write it as \`Advances: goals/${input.scope}\``)
  return O.some(`the scope \`${input.scope}\` names no workspace, packet, \`scratch\` or \`repo\``)
}

const classRefusals = (commit: MessagedCommit): ReadonlyArray<string> => {
  const derived = changeClassesOf(commit.paths)
  const wanted = A.join(derived, ", ")
  return O.match(commit.changeClass, {
    onNone: () => [`no Change-Class trailer: write \`Change-Class: ${wanted}\``],
    onSome: (written) =>
      O.match(S.decodeOption(ChangeClasses)(written), {
        onNone: () => [`the Change-Class trailer \`${written}\` names a class that is not one of the fifteen`],
        onSome: (classes) => {
          const extra = A.filter(classes, (one) => one !== "doc-comment" && !A.contains(derived, one))
          const missing = A.filter(derived, (one) => !A.contains(classes, one))
          return A.isReadonlyArrayEmpty(extra) && A.isReadonlyArrayEmpty(missing)
            ? []
            : [`the Change-Class trailer says \`${written}\`; the paths say \`${wanted}\``]
        }
      })
  })
}

const advancesRefusals = (input: {
  readonly advances: O.Option<string>
  readonly places: CheckPlaces
}): ReadonlyArray<string> =>
  O.match(input.advances, {
    onNone: () => [],
    onSome: (written) =>
      O.match(S.decodeOption(Advances)(written), {
        onNone: () => [
          `the Advances trailer \`${written}\` is not written \`goals/<slug>\` or \`goals/<slug>#<step>\``
        ],
        onSome: ({ goal, step }) =>
          O.match(
            A.findFirst(input.places.goals, (plan) => plan.slug === goal),
            {
              onNone: () => [`the Advances trailer names \`${goal}\`, which is no goal`],
              onSome: (plan) =>
                O.exists(step, (one) => !A.contains(plan.steps, one))
                  ? [
                      `the Advances trailer names step ${O.getOrElse(step, () => "")} of \`${goal}\`, which its plan does not number`
                    ]
                  : []
            }
          )
      })
  })

/**
 * What is wrong with one commit: its header's type, its scope read through the alias table, its `Change-Class`
 * trailer beside the classes its paths give it, and its `Advances` trailer beside the goals and their plans. None
 * when the commit passes.
 *
 * @category predicates
 */
export const refusalsOf = (input: {
  readonly commit: MessagedCommit
  readonly header: CommitHeader
  readonly places: CheckPlaces
}): ReadonlyArray<string> => [
  ...typeRefusals(input.header),
  ...A.getSomes([O.flatMap(input.header.scope, (scope) => scopeRefusal({ scope, places: input.places }))]),
  ...classRefusals(input.commit),
  ...advancesRefusals({ advances: input.commit.advances, places: input.places })
]

/**
 * The Markdown a report of the check writes to the run's summary: a heading naming the range, then each line the
 * check printed, as it printed it, in a fenced block.
 *
 * **Example** (A report of one commit that passes)
 *
 * ```ts
 * import { out } from "../../Report.schema.ts"
 * import { reportOf } from "./Commits.rules.ts"
 *
 * reportOf({ range: "HEAD^1..HEAD^2", lines: [out("aaa fix: a rule: passes")] })
 * // => "### Commit check, report only: HEAD^1..HEAD^2\n\n~~~\naaa fix: a rule: passes\n~~~\n"
 * ```
 *
 * @category formatting
 */
export const reportOf = (input: { readonly range: string; readonly lines: ReadonlyArray<Line> }): string =>
  `### Commit check, report only: ${input.range}\n\n~~~\n${A.join(
    A.map(input.lines, (line) => line.text),
    "\n"
  )}\n~~~\n`

/** Whether a line starts a git scissors cut, after which git ignores everything. */
const isScissors = (line: string): boolean => /^#\s*-{8,}\s*>8\s*-{8,}\s*$/.test(line)

/** Whether a line is a git trailer (`Key: value`). */
const isTrailerLine = (line: string): boolean => /^[A-Za-z][A-Za-z0-9-]*:\s/.test(line)

/** Whether the body already holds a trailer with the given key (case-insensitive). */
const hasTrailer = (input: { readonly body: ReadonlyArray<string>; readonly key: string }): boolean => {
  const prefix = `${Str.toLowerCase(input.key)}:`
  return A.some(input.body, (line) => Str.startsWith(prefix)(Str.toLowerCase(line)))
}

/** Splits a commit message into its body lines and any trailing git comment or scissors block. */
const splitMessage = (
  message: string
): { readonly body: ReadonlyArray<string>; readonly comments: ReadonlyArray<string> } => {
  const lines = Str.split("\n")(message)
  const scissorsAt = A.findFirstIndex(lines, isScissors)
  const beforeScissors = O.match(scissorsAt, {
    onNone: () => lines,
    onSome: (index) => A.take(lines, index)
  })
  const afterScissors = O.match(scissorsAt, {
    onNone: (): ReadonlyArray<string> => [],
    onSome: (index) => A.drop(lines, index)
  })
  const lastBodyIndex = A.findLastIndex(
    beforeScissors,
    (line) => Str.isNonEmpty(Str.trim(line)) && !Str.startsWith("#")(line)
  )
  return O.match(lastBodyIndex, {
    onNone: () => {
      const firstComment = A.findFirstIndex(beforeScissors, (line) => Str.startsWith("#")(line))
      const leadingComments = O.match(firstComment, {
        onNone: (): ReadonlyArray<string> => [],
        onSome: (index) => A.drop(beforeScissors, index)
      })
      return { body: [], comments: [...leadingComments, ...afterScissors] }
    },
    onSome: (index) => {
      const body = A.take(beforeScissors, index + 1)
      const tail = A.drop(beforeScissors, index + 1)
      const firstComment = A.findFirstIndex(tail, (line) => Str.startsWith("#")(line))
      const trailingComments = O.match(firstComment, {
        onNone: (): ReadonlyArray<string> => [],
        onSome: (commentIndex) => A.drop(tail, commentIndex)
      })
      return { body, comments: [...trailingComments, ...afterScissors] }
    }
  })
}

/** Whether `body` ends with a trailer paragraph separated from the subject by at least one blank line. */
const endsWithTrailerBlock = (body: ReadonlyArray<string>): boolean => {
  const lastBlank = A.findLastIndex(body, (line) => Str.isEmpty(Str.trim(line)))
  return O.match(lastBlank, {
    onNone: () => false,
    onSome: (index) => {
      const lastParagraph = A.drop(body, index + 1)
      return (
        A.isReadonlyArrayNonEmpty(lastParagraph) &&
        A.every(lastParagraph, (line) => isTrailerLine(line) || Str.startsWith(" ")(line) || Str.startsWith("\t")(line))
      )
    }
  })
}

/**
 * The `Advances` trailer value a branch name implies: the goal reference when the branch begins with a known goal's
 * slug and a slash, none for any other branch.
 *
 * **Example** (A goal branch gives its Advances value)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { advancesOfBranch } from "./Commits.rules.ts"
 *
 * advancesOfBranch({ branch: "commit-record/step-4-prepare", goals: ["commit-record"] })
 * // => O.some("goals/commit-record")
 * ```
 *
 * @category getters
 */
export const advancesOfBranch = (input: {
  readonly branch: string
  readonly goals: ReadonlyArray<string>
}): O.Option<string> => {
  const parts = Str.split("/")(input.branch)
  if (A.length(parts) < 2 || !O.exists(A.get(parts, 1), Str.isNonEmpty)) return O.none()
  return O.filter(A.head(parts), (slug) => A.contains(input.goals, slug)).pipe(O.map((slug) => `goals/${slug}`))
}

/** The trailers missing from `body` that should be added to the commit message. */
const missingTrailers = (input: {
  readonly body: ReadonlyArray<string>
  readonly classes: ReadonlyArray<ChangeClass>
  readonly advances: O.Option<string>
}): ReadonlyArray<string> =>
  A.getSomes([
    A.isReadonlyArrayNonEmpty(input.classes) && !hasTrailer({ body: input.body, key: "Change-Class" })
      ? O.some(`Change-Class: ${A.join(input.classes, ", ")}`)
      : O.none(),
    O.filter(input.advances, () => !hasTrailer({ body: input.body, key: "Advances" })).pipe(
      O.map((value) => `Advances: ${value}`)
    )
  ])

/** The trailing newline or comment block written after the added trailers. */
const commentSuffix = (comments: ReadonlyArray<string>): string => {
  if (A.isReadonlyArrayEmpty(comments)) return "\n"
  const block = `\n\n${A.join(comments, "\n")}`
  return Str.endsWith("\n")(block) ? block : `${block}\n`
}

/**
 * A commit message with the missing `Change-Class` and `Advances` trailers added before any git comment block:
 * leaves any trailer the author already wrote untouched, appends to an existing trailer block when one is there,
 * or opens a new one after a blank line.
 *
 * **Example** (Adding both trailers to a subject)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { preparedMessage } from "./Commits.rules.ts"
 *
 * preparedMessage({
 *   message: "feat(repo-cli): add prepare\n",
 *   classes: ["tooling"],
 *   advances: O.some("goals/commit-record")
 * })
 * // => "feat(repo-cli): add prepare\n\nChange-Class: tooling\nAdvances: goals/commit-record\n"
 * ```
 *
 * @category formatting
 */
export const preparedMessage = (input: {
  readonly message: string
  readonly classes: ReadonlyArray<ChangeClass>
  readonly advances: O.Option<string>
}): string => {
  const { body, comments } = splitMessage(input.message)
  const toAdd = missingTrailers({ body, classes: input.classes, advances: input.advances })
  if (A.isReadonlyArrayEmpty(toAdd)) return input.message
  const added = A.join(toAdd, "\n")
  const suffix = commentSuffix(comments)
  if (A.isReadonlyArrayEmpty(body)) return `\n\n${added}${suffix}`
  const joiner = endsWithTrailerBlock(body) ? "\n" : "\n\n"
  return `${A.join(body, "\n")}${joiner}${added}${suffix}`
}

/**
 * Classifies one recorded commit through the alias table and path rules: reads `Change-Class` when the trailer is
 * valid, otherwise derives the classes from its changed paths so old history answers as well.
 *
 * @category converting
 */
export const queriedCommitOf = (commit: RecordedCommit): QueriedCommit => {
  const header = headerOf(commit.subject)
  const type = O.map(header, ([one]) => one)
  const scope = O.flatMap(header, ([, one]) => O.map(one, placeOfScope))
  const classes = commit.changeClass.pipe(
    O.flatMap(S.decodeOption(ChangeClasses)),
    O.getOrElse(() => changeClassesOf(commit.paths))
  )
  return QueriedCommit.make({
    commit: commit.commit,
    day: commit.day,
    subject: commit.subject,
    type,
    scope,
    classes,
    advances: commit.advances,
    paths: commit.paths
  })
}

/** Whether an `Advances` trailer value matches a requested goal slug or goal-step reference. */
const matchesGoal = (input: { readonly advances: O.Option<string>; readonly wanted: string }): boolean =>
  input.advances.pipe(
    O.flatMap(S.decodeOption(Advances)),
    O.exists((actual) =>
      O.match(S.decodeOption(Advances)(input.wanted), {
        onNone: () => actual.goal === input.wanted,
        onSome: (expected) =>
          actual.goal === expected.goal &&
          O.match(expected.step, {
            onNone: () => true,
            onSome: (step) => O.contains(actual.step, step)
          })
      })
    )
  )

/**
 * Whether a queried commit satisfies every filter set in `filter`.
 *
 * @category predicates
 */
export const matchesQuery = (input: { readonly commit: QueriedCommit; readonly filter: QueryFilter }): boolean => {
  const { commit, filter } = input
  if (O.exists(filter.changeClass, (wanted) => !A.contains(commit.classes, wanted))) return false
  if (O.exists(filter.scope, (wanted) => !O.contains(commit.scope, placeOfScope(wanted)))) return false
  if (O.exists(filter.type, (wanted) => !O.contains(commit.type, wanted))) return false
  if (O.exists(filter.goal, (wanted) => !matchesGoal({ advances: commit.advances, wanted }))) return false
  return true
}

/**
 * Rolls up the `Change-Class` and `Advances` trailers across a list of non-merge commits: each commit contributes
 * its valid `Change-Class` trailer (or path-derived classes when missing), ordered by `ChangeClass`, and each
 * distinct valid `Advances` trailer in first-seen order.
 *
 * @category converting
 */
export const rollupOf = (commits: ReadonlyArray<RecordedCommit>): CommitRecord => {
  const allClasses = A.flatten(
    A.map(commits, (commit) =>
      commit.changeClass.pipe(
        O.flatMap(S.decodeOption(ChangeClasses)),
        O.getOrElse(() => changeClassesOf(commit.paths))
      )
    )
  )
  const classes = A.filter(ChangeClass.literals, (one) => A.contains(allClasses, one))
  const advances = A.dedupe(
    A.getSomes(
      A.map(commits, (commit) =>
        commit.advances.pipe(O.flatMap(S.decodeOption(Advances)), O.flatMap(S.encodeOption(Advances)))
      )
    )
  )
  return CommitRecord.make({ classes, advances })
}

/**
 * Formats a rolled-up `CommitRecord` as git trailer lines (`Change-Class:` and one `Advances:` per goal reference).
 *
 * @category formatting
 */
export const trailerLinesOf = (record: CommitRecord): ReadonlyArray<string> => [
  ...(A.isReadonlyArrayNonEmpty(record.classes) ? [`Change-Class: ${A.join(record.classes, ", ")}`] : []),
  ...A.map(record.advances, (value) => `Advances: ${value}`)
]

/**
 * Appends any missing rolled-up `Change-Class:` and `Advances:` trailer lines from `record` to a pull request body,
 * leaving trailers already written in `body` untouched.
 *
 * @category formatting
 */
export const withRolledUpTrailers = (input: { readonly body: string; readonly record: CommitRecord }): string => {
  const lines = Str.split("\n")(input.body)
  const toAdd = [
    ...(A.isReadonlyArrayNonEmpty(input.record.classes) && !hasTrailer({ body: lines, key: "Change-Class" })
      ? [`Change-Class: ${A.join(input.record.classes, ", ")}`]
      : []),
    ...(hasTrailer({ body: lines, key: "Advances" })
      ? []
      : A.map(input.record.advances, (value) => `Advances: ${value}`))
  ]
  if (A.isReadonlyArrayEmpty(toAdd)) return input.body
  const trimmed = Str.trimEnd(input.body)
  const block = A.join(toAdd, "\n")
  return Str.isEmpty(trimmed) ? `${block}\n` : `${trimmed}\n\n${block}\n`
}

/**
 * The commit range `p1..p2` of a two-parent merge commit from one line of `git rev-list --parents -n 1`, or none
 * for a single-parent or root commit.
 *
 * @category getters
 */
export const mergeParentRange = (parentsLine: string): O.Option<string> => {
  const tokens = A.filter(Str.split(" ")(Str.trim(parentsLine)), Str.isNonEmpty)
  return O.all([A.get(tokens, 1), A.get(tokens, 2)]).pipe(O.map(([first, second]) => `${first}..${second}`))
}
