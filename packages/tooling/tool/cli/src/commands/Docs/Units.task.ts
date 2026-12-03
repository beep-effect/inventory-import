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

/** Emit one reproducible unit snapshot and its merge attribution, with the declaration from the swept main tip. */
export const docsUnits = Effect.fn("docs.units")(function* (input: {
  readonly enrollment: string
  readonly repository: string
  readonly merge: O.Option<string>
}): Effect.fn.Return<string, RepoError | S.SchemaError, Repo> {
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
  const merge = yield* S.decodeEffect(CommitId)(O.getOrElse(input.merge, () => main))
  const history = yield* git("rev-list", "--first-parent", main).pipe(Effect.map(Str.trim), Effect.map(Str.split("\n")))
  const offset = A.findFirstIndex(history, (sha) => sha === merge)
  if (O.isNone(offset)) return yield* problem("Merge is outside first-parent main.")
  const kinds = yield* git("show", main + ":agent-record.units.json").pipe(
    Effect.flatMap(S.decodeEffect(S.fromJsonString(UnitKinds)))
  )
  const repository = enrolled.value.repository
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
  const parent = history[offset.value + 1]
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
  return yield* S.encodeEffect(S.fromJsonString(UnitSnapshot))(
    UnitSnapshot.make({
      repository,
      merge,
      units,
      touched: touchedUnits({ before, after, paths })
    })
  )
})
