/**
 * Trace the lines introduced by one first-parent commit through thirty days of subsequent main history.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommitId, Rework } from "@beep/agent-record-model/Outcome"
import { UnknownValue } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { blameLines, laterGoalStep } from "./Rework.rules.ts"
import type { EnrolledHistory } from "./Units.task.ts"
import { enrolledHistory, unitsAt } from "./Units.task.ts"

const observationWindow = Duration.days(30)

interface Window {
  readonly tip: string
  readonly complete: boolean
  readonly successors: Readonly<Record<string, string>>
}

const windowAt = Effect.fn("rework.window")(function* ({
  git,
  main,
  merge,
  offset,
  history
}: EnrolledHistory): Effect.fn.Return<Window, RepoError> {
  const log = yield* git("log", "--first-parent", "--format=%H %cI", main)
  const dates = R.fromEntries(
    A.filterMap(
      Str.split(Str.trim(log), "\n"),
      Filter.fromPredicateOption((line) => {
        const [sha, iso] = Str.split(line, " ")
        return O.map(S.decodeUnknownOption(S.DateTimeUtcFromString)(iso), (at) => [sha, at] as const)
      })
    )
  )
  const start = dates[merge]
  if (start === undefined) return yield* RepoError.make({ path: "rework", message: "Missing commit time." })
  const end = DateTime.addDuration(start, observationWindow)
  const later = A.reverse(A.take(history, offset))
  const links = A.filterMap(later, (sha, index) => {
    const when = dates[sha]
    return when !== undefined && DateTime.between(when, { minimum: start, maximum: end })
      ? Result.succeed([later[index - 1] ?? merge, sha] as const)
      : Result.failVoid
  })
  return {
    tip: O.match(A.last(links), { onNone: () => merge, onSome: ([, sha]) => sha }),
    successors: R.fromEntries(links),
    complete: DateTime.isGreaterThanOrEqualTo(dates[main] ?? start, end)
  }
})

const blamePath = Effect.fn("rework.blamePath")(function* (input: {
  readonly selected: EnrolledHistory
  readonly window: Window
  readonly path: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
  const { git, merge } = input.selected
  const { tip, successors } = input.window
  const path = input.path
  const old = yield* git("blame", "--first-parent", "--line-porcelain", merge, "--", path)
  const owned = R.fromEntries(
    A.map(
      A.filter(blameLines(old), (row) => row.commit === merge),
      (row) => [String(row.line), true] as const
    )
  )
  const last = yield* git("blame", "--reverse", "--first-parent", "--line-porcelain", merge + ".." + tip, "--", path)
  return A.flatMap(blameLines(last), (row) => {
    const next = successors[row.commit]
    return next !== undefined && row.commit !== tip && R.has(owned, String(row.line)) ? [next] : []
  })
})

const rewrites = Effect.fn("rework.rewrites")(function* (input: {
  readonly selected: EnrolledHistory
  readonly window: Window
}): Effect.fn.Return<{ readonly counts: Readonly<Record<string, number>>; readonly binary: boolean }, RepoError> {
  const { git, merge, offset, history } = input.selected
  const parent = history[offset + 1]
  const changes = yield* git(
    "diff-tree",
    "--no-commit-id",
    "-r",
    "-z",
    "--numstat",
    "--no-renames",
    ...(parent === undefined ? ["--root", merge] : [parent, merge])
  )
  const entries = Str.split(changes, "\0")
  const binary = A.some(entries, (entry) => Str.startsWith("-\t-\t")(entry))
  const counted = yield* Effect.reduce(
    input.window.tip === merge ? [] : entries,
    () => ({ counts: HashMap.empty<string, number>(), order: Chunk.empty<string>() }),
    (acc, entry) => {
      const path = /^([1-9]\d*)\t\d+\t([\s\S]+)$/.exec(entry)?.[2]
      if (path === undefined) return Effect.succeed(acc)
      return blamePath({ ...input, path }).pipe(
        Effect.map(
          A.reduce(acc, (state, sha) => {
            const count = HashMap.get(state.counts, sha)
            return {
              counts: HashMap.set(state.counts, sha, O.getOrElse(count, () => 0) + 1),
              order: O.isNone(count) ? Chunk.prepend(state.order, sha) : state.order
            }
          })
        )
      )
    }
  )
  const counts = R.fromEntries(
    Chunk.map(Chunk.reverse(counted.order), (sha) => [sha, HashMap.getUnsafe(counted.counts, sha)] as const)
  )
  return { counts, binary }
})

/**
 * Return positive rework rows and distinguish a complete negative observation from an open window.
 *
 * @category programs
 */
export const docsRework = Effect.fn("docs.rework")(function* (input: {
  readonly repository: string
  readonly enrollment: string
  readonly merge: string
}): Effect.fn.Return<string, RepoError | S.SchemaError, Repo> {
  const selected = yield* enrolledHistory({ ...input, merge: O.some(input.merge) })
  const { git, main, merge, repository, history } = selected
  const window = yield* windowAt(selected)
  const { counts, binary } = yield* rewrites({ selected, window })
  const original = yield* unitsAt(selected)
  const rows = yield* Effect.filterMapEffect(
    R.toEntries(counts),
    Filter.makeEffect(
      Effect.fnUntraced(function* ([sha, lines]): Effect.fn.Return<
        Result.Result<Rework, void>,
        RepoError | S.SchemaError
      > {
        const by = yield* CommitId.decodeEffect(sha)
        const position = A.findFirstIndex(history, (sha) => sha === by)
        if (O.isNone(position))
          return yield* RepoError.make({ path: "rework", message: "Rewrite is outside pinned first-parent history." })
        const rewrite = yield* unitsAt({ ...selected, merge: by, offset: position.value })
        if (laterGoalStep({ original: original.touched, rewrite: rewrite.touched })) return Result.failVoid
        const at = yield* git("show", "-s", "--format=%cI", by).pipe(Effect.map(Str.trim))
        const row = yield* Rework.decodeEffect({ kind: "Rework", repository, merge, by, at, lines })
        return Result.succeed(row)
      })
    ),
    { concurrency: 1 }
  )
  const encoded = yield* Rework.Collection.encodeEffect(rows)
  return yield* UnknownValue.FromJson.encodeUnknownEffect({
    repository,
    merge,
    through: main,
    mark: A.isReadonlyArrayNonEmpty(rows) ? "Reworked" : !binary && window.complete ? "NoReworkObserved" : "Unknown",
    rewrites: encoded
  })
})
