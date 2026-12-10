/**
 * Summarizes, over a log, which classes commits touch, beside the type and scope their headers declare.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { changeClassesOf, classOf, headerOf, kindScopes, placeOf, placeOfScope } from "../Commits/Commits.rules.ts"
import type { LoggedCommit } from "../Commits/Commits.schema.ts"
import { ChangeClass, PathClass } from "../Commits/Commits.schema.ts"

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
