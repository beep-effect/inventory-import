/**
 * Trace the lines introduced by one first-parent commit through thirty days of subsequent main history.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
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
  const dates: Record<string, DateTime.Utc> = {}
  for (const line of Str.split(Str.trim(log), "\n")) {
    const [sha, iso] = Str.split(line, " ")
    const at = S.decodeUnknownOption(S.DateTimeUtcFromString)(iso)
    if (O.isSome(at)) dates[sha] = at.value
  }
  const start = dates[merge]
  if (start === undefined) return yield* RepoError.make({ path: "rework", message: "Missing commit time." })
  const end = DateTime.addDuration(start, observationWindow)
  const later = A.reverse(A.take(history, offset))
  const successors: Record<string, string> = {}
  let tip: string = merge
  let previous: string = merge
  for (const sha of later) {
    const when = dates[sha]
    if (when !== undefined && DateTime.between(when, { minimum: start, maximum: end })) {
      successors[previous] = sha
      tip = sha
    }
    previous = sha
  }
  return { tip, successors, complete: DateTime.isGreaterThanOrEqualTo(dates[main] ?? start, end) }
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
  const counts: Record<string, number> = {}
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
  if (input.window.tip !== merge) {
    for (const entry of entries) {
      const match = /^([1-9]\d*)\t\d+\t([\s\S]+)$/.exec(entry)
      const path = match?.[2]
      if (path === undefined) continue
      const commits = yield* blamePath({ ...input, path })
      for (const by of commits) counts[by] = (counts[by] ?? 0) + 1
    }
  }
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
  const rows: Array<Rework> = []
  for (const [sha, lines] of R.toEntries(counts)) {
    const by = yield* CommitId.decodeEffect(sha)
    const position = A.findFirstIndex(history, (sha) => sha === by)
    if (O.isNone(position))
      return yield* RepoError.make({ path: "rework", message: "Rewrite is outside pinned first-parent history." })
    const rewrite = yield* unitsAt({ ...selected, merge: by, offset: position.value })
    if (laterGoalStep({ original: original.touched, rewrite: rewrite.touched })) continue
    const at = yield* git("show", "-s", "--format=%cI", by).pipe(Effect.map(Str.trim))
    const row = yield* Rework.decodeEffect({ kind: "Rework", repository, merge, by, at, lines })
    rows.push(row)
  }
  const encoded = yield* Rework.Collection.encodeEffect(rows)
  return yield* UnknownValue.FromJson.encodeUnknownEffect({
    repository,
    merge,
    through: main,
    mark: A.isReadonlyArrayNonEmpty(rows) ? "Reworked" : !binary && window.complete ? "NoReworkObserved" : "Unknown",
    rewrites: encoded
  })
})
