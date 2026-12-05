/**
 * Read a merge and its first parent from a locally swept, enrolled repository.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LocalEnrollment } from "@beep/agent-record-model/LocalEnrollment"
import type { UnitOfWork } from "@beep/agent-record-model/Outcome"
import { CommitId } from "@beep/agent-record-model/Outcome"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { touchedUnits, unitIndex } from "./Units.rules.ts"
import { UnitKinds, UnitSnapshot } from "./Units.schema.ts"

const problem = (message: string) => RepoError.make({ path: "units", message })

type Selection = { readonly enrollment: string; readonly repository: string; readonly merge: O.Option<string> }
/**
 * The pinned first-parent chain and enrolled clone used by the unit and rework readers.
 *
 * @category models
 */
export type EnrolledHistory = {
  readonly git: (...args: ReadonlyArray<string>) => Effect.Effect<string, RepoError>
  readonly main: string
  readonly merge: CommitId
  readonly history: ReadonlyArray<string>
  readonly offset: number
  readonly repository: UnitOfWork["repository"]
}

/**
 * Pin a full enrolled repository's first-parent history before reading any outcomes.
 *
 * @category programs
 */
export const enrolledHistory = Effect.fn("units.history")(function* (
  input: Selection
): Effect.fn.Return<EnrolledHistory, RepoError | S.SchemaError, Repo> {
  const repo = yield* Repo
  const local = yield* repo.json(LocalEnrollment)(input.enrollment)
  const enrolled = A.findFirst(local.repositories, (item) => item.repository === input.repository)
  if (O.isNone(enrolled)) return yield* problem("Repository is outside enrollment.")
  const cwd = enrolled.value.clones[0]
  const git = (...args: Array<string>) =>
    repo
      .run("git", args, { cwd })
      .pipe(
        Effect.flatMap((answer) =>
          answer.code === 0
            ? Effect.succeed(answer.stdout)
            : Effect.fail(problem(`Git ${args[0]} could not read the enrolled repository.`))
        )
      )
  const origin = yield* git("remote", "get-url", "origin").pipe(Effect.map(Str.trim))
  const name = Str.toLowerCase(input.repository)
  if (
    !A.contains(
      ["https://github.com/" + name, "git@github.com:" + name, "ssh://git@github.com/" + name],
      Str.toLowerCase(Str.replace(/\.git$/, "")(origin))
    )
  )
    return yield* problem("Clone origin differs from enrollment.")
  const shallow = yield* git("rev-parse", "--is-shallow-repository").pipe(Effect.map(Str.trim))
  if (shallow !== "false") return yield* problem("Units require full first-parent history.")
  const main = yield* git("rev-parse", "refs/remotes/origin/main").pipe(Effect.map(Str.trim))
  const merge = yield* input.merge.pipe(
    O.getOrElse(() => main),
    S.decodeEffect(CommitId)
  )
  const history = yield* git("rev-list", "--first-parent", main).pipe(Effect.map(Str.trim), Effect.map(Str.split("\n")))
  const offset = A.findFirstIndex(history, (sha) => sha === merge)
  if (O.isNone(offset)) return yield* problem("Merge is outside first-parent main.")
  return { git, main, merge, history, offset: offset.value, repository: enrolled.value.repository }
})

/**
 * Read the graph units at one commit in a pinned history.
 *
 * @category programs
 */
export const unitsAt = Effect.fn("units.at")(function* (
  input: EnrolledHistory
): Effect.fn.Return<UnitSnapshot, RepoError | S.SchemaError> {
  const { git, main, repository, merge, history, offset } = input
  const kinds = yield* git("show", main + ":agent-record.units.json").pipe(
    Effect.flatMap(S.decodeEffect(S.fromJsonString(UnitKinds)))
  )
  const snapshot = Effect.fn("units.snapshot")(function* (
    sha: string
  ): Effect.fn.Return<ReturnType<typeof unitIndex>, RepoError> {
    const files = yield* git("ls-tree", "-rz", "--name-only", sha, "--", "goals", "explorations").pipe(
      Effect.map(Str.split("\0"))
    )
    const paths = A.filter(files, (path) =>
      /^(?:goals\/[^/]+\/(?:SPEC|PLAN)|explorations\/[^/]+\/README)\.md$/.test(path)
    )
    const sources = yield* Effect.forEach(
      paths,
      (path) => git("show", sha + ":" + path).pipe(Effect.map((source) => [path, source] as const)),
      { concurrency: 8 }
    )
    return unitIndex({ repository, kinds, sources: R.fromEntries(sources) })
  })
  const parent = history[offset + 1]
  const before = parent === undefined ? {} : yield* snapshot(parent)
  const after = yield* snapshot(merge)
  const paths = yield* git(
    "diff-tree",
    "--no-renames",
    "--no-commit-id",
    "--name-only",
    "-r",
    "-z",
    ...(parent === undefined ? ["--root", merge] : [parent, merge]),
    "--",
    "goals",
    "explorations"
  ).pipe(Effect.map(Str.split("\0")))
  const units = A.sort(
    A.map(R.values(after), (entry) => entry.unit),
    Order.mapInput(Order.String, (unit: UnitOfWork) => unit.id)
  )
  return UnitSnapshot.make({
    repository,
    merge,
    units,
    touched: touchedUnits({ before, after, paths })
  })
})

/**
 * Emit the unit snapshot JSON for the selected first-parent commit.
 *
 * @category programs
 */
export const docsUnits = (input: Selection) =>
  enrolledHistory(input).pipe(Effect.flatMap(unitsAt), Effect.flatMap(S.encodeEffect(S.fromJsonString(UnitSnapshot))))
