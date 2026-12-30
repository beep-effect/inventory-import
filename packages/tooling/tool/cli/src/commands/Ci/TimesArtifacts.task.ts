/**
 * The turbo times a run of `ci.yml` keeps: the `turbo-runs-*` artifacts its jobs uploaded (`.turbo/runs/*.json`),
 * downloaded through `gh run download` into a folder that is removed once each summary in it is read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"

/** What `gh run download` says when the run holds none of the artifacts named: GitHub no longer has them. */
const noneHeld = (said: string): boolean =>
  Str.includes("no valid artifacts")(said) || Str.includes("no artifact matches")(said)

/** What a download of a run's kept times is given. */
interface ArtifactsAsk<Summary> {
  /** The run's id. */
  readonly run: number
  /** The repository, `<owner>/<name>`; the checkout's own when none is named. */
  readonly repository: O.Option<string>
  /** The artifacts to read, by name. */
  readonly artifacts: A.NonEmptyReadonlyArray<string>
  /** Reads the text of one turbo summary. */
  readonly summary: (text: string) => Effect.Effect<Summary, S.SchemaError>
}

/** One artifact that was held, with what each turbo summary in it reads as. */
interface HeldArtifact<Summary> {
  readonly artifact: string
  readonly summaries: ReadonlyArray<Summary>
}

/** Every turbo summary in a folder and the folders under it. */
const summariesIn = Effect.fnUntraced(function* <Summary>(input: {
  readonly dir: string
  readonly summary: ArtifactsAsk<Summary>["summary"]
}): Effect.fn.Return<ReadonlyArray<Summary>, RepoError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const names = yield* fs
    .readDirectory(input.dir, { recursive: true })
    .pipe(Effect.mapError(RepoError.fromPathError(input.dir)))
  return yield* Effect.forEach(
    A.filter(names, Str.endsWith(".json")),
    (name) => {
      const file = path.join(input.dir, name)
      return fs.readFileString(file).pipe(Effect.flatMap(input.summary), Effect.mapError(RepoError.fromPathError(file)))
    },
    { concurrency: 1 }
  )
})

/**
 * The turbo summaries in the artifacts named, for each artifact the run still holds. One it does not hold is left out
 * of the answer; a download that failed for any other reason, or a summary that does not read, fails.
 *
 * **Details**
 *
 * One download costs about one call of GitHub's core quota to list the run's artifacts and one for each artifact named.
 * The summaries are read one at a time, so `summary` decides how much of each stays in memory.
 *
 * @category programs
 */
export const timesArtifacts = Effect.fn("Ci.timesArtifacts")(function* <Summary>(
  ask: ArtifactsAsk<Summary>
): Effect.fn.Return<ReadonlyArray<HeldArtifact<Summary>>, RepoError, Repo | FileSystem.FileSystem | Path.Path> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const dir = yield* fs
        .makeTempDirectoryScoped({ prefix: "beep-ci-times-" })
        .pipe(Effect.mapError(RepoError.fromPathError("a temporary folder")))
      const answer = yield* repo.run(
        "gh",
        [
          "run",
          "download",
          `${ask.run}`,
          ...A.flatMap(O.toArray(ask.repository), (repository) => ["--repo", repository]),
          "--dir",
          dir,
          ...A.flatMap(ask.artifacts, (artifact) => ["--name", artifact])
        ],
        { stdin: "" }
      )
      if (answer.code !== 0) {
        if (noneHeld(answer.stderr)) return []
        return yield* RepoError.make({
          path: "gh",
          message: `Downloading the kept turbo times of run ${ask.run} failed (gh exited ${answer.code}): ${Str.trim(answer.stderr)}`
        })
      }
      // One artifact named is unpacked into the folder itself; several, each into a folder of its name.
      const alone = ask.artifacts.length === 1
      const placed = yield* Effect.forEach(
        ask.artifacts,
        (artifact) => {
          const own = path.join(dir, artifact)
          return fs.exists(own).pipe(
            Effect.orElseSucceed(() => false),
            Effect.map((unpacked) => (unpacked ? [{ artifact, at: own }] : alone ? [{ artifact, at: dir }] : []))
          )
        },
        { concurrency: 1 }
      )
      return yield* Effect.forEach(
        A.flatten(placed),
        ({ artifact, at }) =>
          Effect.map(summariesIn({ dir: at, summary: ask.summary }), (summaries) => ({ artifact, summaries })),
        { concurrency: 1 }
      )
    })
  )
})
