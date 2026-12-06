/**
 * Classifies changed paths and summarizes, over a log, which classes commits touch, beside the type and scope their
 * headers declare.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { endingOf } from "../Laws/Kinds.schema.ts"
import type { LoggedCommit } from "./Changes.schema.ts"
import { ChangeClass, PathClass } from "./Changes.schema.ts"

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
 * import { classOf } from "./Changes.rules.ts"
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
  return O.getOrElse(
    O.map(
      A.findFirst(pathRules, ([, fits]) => fits(at)),
      ([one]) => one
    ),
    (): PathClass => "Other"
  )
}

/** The type, the scope when one is written, of a conventional header; none for a subject that is not one. */
const headerOf = (subject: string): O.Option<readonly [type: string, scope: O.Option<string>]> =>
  O.map(
    Str.match(/^([a-z]+)(?:\(([^)]*)\))?!?: /)(subject),
    (found) => [found[1] ?? "", O.filter(O.fromNullishOr(found[2]), Str.isNonEmpty)] as const
  )

/**
 * The place of a path: `scratch` for the scratchpad, else the workspace that holds it, named without its npm scope
 * (`catalog-domain`), else a packet (`goal:drizzle`, `exploration:identity`), `repo` for anything else, a workflow
 * included (`ci` is a kind of change, the decision "scope aliases for synonyms").
 */
const placeOf = (input: {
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

/** The scopes that name a kind of change, not a place: each leaves the scope for the `Change-Class` trailer. */
const kindScopes: ReadonlyArray<string> = ["decisions", "goals", "explorations", "docs", "laws", "ci"]

/**
 * The place a written scope names, read through the alias table: `cli` names `repo-cli`, a scope with no alias names
 * itself.
 *
 * **Example** (A scope read through the alias table)
 *
 * ```ts
 * import { placeOfScope } from "./Changes.rules.ts"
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
 * import { changeClassesOf } from "./Changes.rules.ts"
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

/** The most first, then by name. */
const byCountThenName: Order.Order<readonly [string, number]> = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (pair: readonly [string, number]) => pair[1]),
  Order.mapInput(Order.String, (pair: readonly [string, number]) => pair[0])
)

/** How many times each value is in `values`, the most first, then by name. */
const counted = (values: ReadonlyArray<string>): ReadonlyArray<readonly [string, number]> => {
  const distinct = A.dedupe(values)
  const counts = A.map(distinct, (value) => A.length(A.filter(values, (one) => one === value)))
  return A.sort(A.zip(distinct, counts), byCountThenName)
}

const named = (pairs: ReadonlyArray<readonly [string, number]>): string =>
  Str.isEmpty(
    A.join(
      A.map(pairs, ([value, count]) => `${value} (${count})`),
      ", "
    )
  )
    ? "none"
    : A.join(
        A.map(pairs, ([value, count]) => `${value} (${count})`),
        ", "
      )

const percent = ({ part, whole }: { readonly part: number; readonly whole: number }): string =>
  whole === 0 ? "0%" : `${Math.round((part / whole) * 100)}%`

/** A commit's classes, in the order `PathClass` lists them, each once. */
const classesOf = (commit: LoggedCommit): ReadonlyArray<PathClass> =>
  A.filter(PathClass.literals, (one) => A.some(commit.paths, (path) => classOf(path) === one))

/**
 * The census of `commits` (a log without merges, newest first): how many commits touch each path class and how many
 * touch it alone, how many classes a commit touches, the class sets each declared type comes with, the `docs`
 * commits that touch code, and how often a declared scope names a place the commit touched.
 *
 * @category formatting
 */
export const censusLines = (input: {
  readonly at: string
  readonly commits: ReadonlyArray<LoggedCommit>
  readonly workspaces: ReadonlyArray<readonly [dir: string, name: string]>
}): ReadonlyArray<Line> => {
  const commits = A.filter(input.commits, (commit) => A.isReadonlyArrayNonEmpty(commit.paths))
  const total = A.length(commits)
  const withClasses = A.map(commits, (commit) => [commit, classesOf(commit)] as const)
  const conventional = A.filter(commits, (commit) => O.isSome(headerOf(commit.subject)))
  const byClass = A.map(PathClass.literals, (one) => {
    const touching = A.filter(withClasses, ([, classes]) => A.contains(classes, one))
    const alone = A.filter(touching, ([, classes]) => A.length(classes) === 1)
    return out(
      `  ${one}: touched by ${A.length(touching)} (${percent({ part: A.length(touching), whole: total })}), alone in ${A.length(alone)}`
    )
  })
  const sizes = A.map(withClasses, ([, classes]) => A.length(classes))
  const sizeWords = A.join(
    A.map([1, 2, 3], (size) => `${size}: ${A.length(A.filter(sizes, (one) => one === size))}`),
    ", "
  )
  const types = counted(A.getSomes(A.map(conventional, (commit) => O.map(headerOf(commit.subject), ([type]) => type))))
  const byType = A.map(types, ([type, count]) => {
    const sets = A.getSomes(
      A.map(withClasses, ([commit, classes]) =>
        O.filter(O.some(A.join(classes, "+")), () =>
          O.exists(headerOf(commit.subject), ([declared]) => declared === type)
        )
      )
    )
    return out(`  ${type} (${count}): ${named(A.take(counted(sets), 4))}`)
  })
  const docsTouchingCode = A.filter(
    withClasses,
    ([commit, classes]) =>
      O.exists(headerOf(commit.subject), ([type]) => type === "docs") &&
      A.some(classes, (one) => PathClass.isCode(one) && one !== "Generated")
  )
  const docsCommits = A.length(
    A.filter(commits, (commit) => O.exists(headerOf(commit.subject), ([type]) => type === "docs"))
  )
  const docsCode = counted(
    A.flatMap(docsTouchingCode, ([, classes]) =>
      A.filter(classes, (one) => PathClass.isCode(one) && one !== "Generated")
    )
  )
  const goalSlugs = A.dedupe(
    A.getSomes(
      A.flatMap(commits, (commit) =>
        A.map(commit.paths, (path) =>
          O.flatMap(Str.match(/^goals\/([^/]+)\//)(path), (found) => O.fromNullishOr(found[1]))
        )
      )
    )
  )
  const changeSets = counted(A.map(commits, (commit) => A.join(changeClassesOf(commit.paths), "+")))
  const changeCounts = A.map(ChangeClass.literals, (one) => {
    const touching = A.length(A.filter(commits, (commit) => A.contains(changeClassesOf(commit.paths), one)))
    return `${one} ${touching}`
  })
  const scoped = A.getSomes(
    A.map(withClasses, ([commit]) =>
      O.flatMap(headerOf(commit.subject), ([, scope]) =>
        O.map(scope, (written) => {
          const places = A.dedupe(A.map(commit.paths, (path) => placeOf({ path, workspaces: input.workspaces })))
          const family = A.dedupe(A.getSomes(A.map(places, (place) => A.head(Str.split("-")(place)))))
          const place = placeOfScope(written)
          return [
            written,
            A.contains(places, place)
              ? "place"
              : A.contains(family, place)
                ? "family"
                : A.contains(kindScopes, written)
                  ? "kind"
                  : A.contains(goalSlugs, written)
                    ? "goal"
                    : "neither"
          ] as const
        })
      )
    )
  )
  const scopeCount = (verdict: string): number => A.length(A.filter(scoped, ([, said]) => said === verdict))
  const unplaced = counted(
    A.getSomes(A.map(scoped, ([written, said]) => (said === "neither" ? O.some(written) : O.none())))
  )
  const places = counted(
    A.flatMap(commits, (commit) =>
      A.dedupe(A.map(commit.paths, (path) => placeOf({ path, workspaces: input.workspaces })))
    )
  )
  return [
    out(
      `changes census at ${input.at}: ${total} commits that changed a file, no merges; ${A.length(conventional)} (${percent({ part: A.length(conventional), whole: total })}) with a conventional header`
    ),
    out("path classes, each commit counted once a class:"),
    ...byClass,
    out(`classes a commit touches: ${sizeWords}, 4 or more: ${A.length(A.filter(sizes, (one) => one >= 4))}`),
    out("declared type, then its most common class sets:"),
    ...byType,
    out(
      `docs commits that touch code: ${A.length(docsTouchingCode)} of ${docsCommits} (${percent({ part: A.length(docsTouchingCode), whole: docsCommits })}); the classes: ${named(docsCode)}`
    ),
    ...A.map(A.take(docsTouchingCode, 5), ([commit, classes]) =>
      out(`  ${Str.slice(0, 9)(commit.commit)} ${A.join(classes, "+")}: ${commit.subject}`)
    ),
    out(`change classes, commits touching each: ${A.join(changeCounts, ", ")}`),
    out(`  the most common change-class sets: ${named(A.take(changeSets, 12))}`),
    out(
      `declared scopes, read through the aliases: ${A.length(scoped)}; a place the commit touched ${scopeCount("place")}, its family ${scopeCount("family")}, a kind of change ${scopeCount("kind")}, a goal ${scopeCount("goal")}, neither ${scopeCount("neither")}; no scope ${A.length(conventional) - A.length(scoped)}`
    ),
    out(`  scopes that name none of those, the most first: ${named(A.take(unplaced, 20))}`),
    out(`places touched, the most first: ${named(A.take(places, 25))}`)
  ]
}
