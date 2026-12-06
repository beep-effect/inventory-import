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

/** The endings of the module kinds that declare a schema a wire or a store reads (docs/map.md). */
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
  const base = baseOf(path)
  if (/(^|\/)decisions\/[^/]+\.md$/.test(path) || base === "DECISIONS.md" || base === "VERDICTS.md") return "Decision"
  if (startsWithAny(["explorations/", "goals/"])(path)) return "Packet"
  if (startsWithAny([".agents/", ".claude/", ".codex/"])(path) || base === "AGENTS.md" || base === "CLAUDE.md")
    return "Agent"
  if (
    /(^|\/)ledgers\/[^/]+\.json$/.test(path) ||
    Str.endsWith(".lock.json")(base) ||
    base === "defaults-baseline.json" ||
    base === "Encoded.types.test.ts" ||
    Str.endsWith(".ttl")(base) ||
    A.contains(generatedPages, path)
  )
    return "Generated"
  if (Str.endsWith(".md")(base) || Str.endsWith(".mdx")(base)) return "Docs"
  if (Str.startsWith("scratchpad/")(path)) return "Scratch"
  if (Str.startsWith(".github/")(path)) return "Ci"
  if (base === "bun.lock" || base === "package.json" || startsWithAny(["patches/", "vendor/"])(path))
    return "Dependency"
  if (
    base === "turbo.json" ||
    /^tsconfig.*\.json$/.test(base) ||
    Str.endsWith(".jsonc")(base) ||
    base === "lefthook.yml" ||
    Str.startsWith(".")(base)
  )
    return "Config"
  if (/(^|\/)migrations\//.test(path)) return "Migration"
  if (/\.test\.tsx?$/.test(base) || /(^|\/)test\//.test(path)) return "Test"
  if (Str.endsWith(".tsx")(base) || Str.endsWith(".css")(base) || O.contains(endingOf(path), "atoms")) return "Ui"
  if (O.exists(endingOf(path), (ending) => A.contains(schemaEndings, ending))) return "Schema"
  if (startsWithAny(["packages/tooling/", "scripts/"])(path)) return "Tooling"
  if (/\.(ts|mts|js|mjs|sql)$/.test(base)) return "Source"
  return "Other"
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
 * The scopes that are synonyms of a place, each with the place it names (explorations/change-taxonomy, the decision
 * "scope aliases for synonyms"). History is read through the same table.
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

/** How many times each value is in `values`, the most first, then by name. */
const counted = (values: ReadonlyArray<string>): ReadonlyArray<readonly [string, number]> =>
  A.sort(
    A.map(A.dedupe(values), (value) => [value, A.length(A.filter(values, (one) => one === value))] as const),
    Order.combine(
      Order.mapInput(Order.flip(Order.Number), ([, count]: readonly [string, number]) => count),
      Order.mapInput(Order.String, ([value]: readonly [string, number]) => value)
    )
  )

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
 * **Details**
 *
 * explorations/change-taxonomy, research 04.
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
