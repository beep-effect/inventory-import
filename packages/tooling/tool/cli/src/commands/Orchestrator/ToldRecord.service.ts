/**
 * The tell's record: one line a job told, in `<git common dir>/beep/told.ndjson`, beside the edit hook's record, so a
 * job is told once and `check pressure` can read when a CI refusal reached its owner.
 *
 * **Details**
 *
 * Must not break: a line holds a job's id, its pull request, its name and two instants, never a log line or a path.
 * Only the tell timer of the holder's machine writes it, one pass at a time, so a pass reads the whole file and writes
 * it back. A line that does not decode is skipped, and a missing file is an empty record.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { ToldEntry } from "./Tell.schema.ts"

/**
 * The record's contract.
 *
 * @category services
 */
export interface ToldRecordShape {
  /** Every line kept; none when the file is missing. */
  readonly read: Effect.Effect<ReadonlyArray<ToldEntry>, RepoError>
  /** Writes these lines as the whole record. */
  readonly write: (entries: ReadonlyArray<ToldEntry>) => Effect.Effect<void, RepoError>
}

/**
 * The tell's record of the jobs told.
 *
 * @category services
 */
export class ToldRecord extends Context.Service<ToldRecord, ToldRecordShape>()($I.id("ToldRecord")) {
  /**
   * The clone's record: `beep/told.ndjson` in the git common dir of the checkout the repository is in.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ToldRecord, never, Repo> = Effect.gen(function* () {
    const repo = yield* Repo
    const fileOf = Effect.fn("ToldRecord.file")(function* (): Effect.fn.Return<string, RepoError> {
      const answer = yield* repo.run("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
        cwd: repo.root
      })
      const common = Str.trim(answer.stdout)
      if (answer.code !== 0 || Str.isEmpty(common)) {
        return yield* RepoError.make({ path: "git", message: "git did not name the clone's common dir" })
      }
      return repo.join(common, "beep", "told.ndjson")
    })
    const read: ToldRecordShape["read"] = Effect.gen(function* () {
      const file = yield* fileOf()
      if (!(yield* repo.exists(file))) return A.empty<ToldEntry>()
      const text = yield* repo.text(file)
      return A.getSomes(
        A.map(Str.split("\n")(text), (line) =>
          Str.isEmpty(Str.trim(line)) ? O.none() : ToldEntry.FromJson.decodeOption(Str.trim(line))
        )
      )
    }).pipe(Effect.withSpan("ToldRecord.read"))
    const write: ToldRecordShape["write"] = Effect.fn("ToldRecord.write")(function* (
      entries: ReadonlyArray<ToldEntry>
    ): Effect.fn.Return<void, RepoError> {
      const file = yield* fileOf()
      const lines = yield* Effect.forEach(entries, (entry) =>
        ToldEntry.FromJson.encodeEffect(entry).pipe(
          Effect.mapError((failure) => RepoError.make({ path: file, message: failure.message }))
        )
      )
      yield* repo.write(
        file,
        A.join(
          A.map(lines, (line) => `${line}\n`),
          ""
        )
      )
    })
    return ToldRecord.of({ read, write })
  }).pipe(Layer.effect(ToldRecord))
}
