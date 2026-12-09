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
import type { CheckPlaces, CommitHeader, MessagedCommit } from "./Commits.schema.ts"
import { Advances, ChangeClass, ChangeClasses, ConventionalType, PathClass } from "./Commits.schema.ts"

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
