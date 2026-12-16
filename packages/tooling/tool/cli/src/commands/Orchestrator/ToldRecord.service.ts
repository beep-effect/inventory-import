/**
 * The tell's record: one line a job told, in `<git common dir>/beep/told.ndjson`, beside the edit hook's record, so a
 * job is told once and `check pressure` can read when a CI refusal reached its owner.
 *
 * **Details**
 *
 * Must not break: a line holds a job's id, its pull request, its name and two instants, never a log line or a path.
 * A pass reads the whole file and writes it back, to a file beside it that is then renamed over it, so a write that
 * fails leaves the record it read. Nothing locks it: the timer runs one pass at a time, but an `orchestrator tell` run
 * by hand beside it can overlap, and then the later write drops the other's new lines, so those jobs are told again
 * by the next pass; none is lost. A line that does not decode is skipped, and a missing file is an empty record.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { commonDirFile } from "../Hook/EditRecords.service.ts"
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
  static readonly layer: Layer.Layer<ToldRecord, never, Repo | FileSystem.FileSystem> = Effect.gen(function* () {
    const repo = yield* Repo
    const fs = yield* FileSystem.FileSystem
    const fileOf = Effect.fn("ToldRecord.file")(function* (): Effect.fn.Return<string, RepoError> {
      const found = yield* commonDirFile("told.ndjson").pipe(Effect.provideService(Repo, repo))
      if (O.isNone(found)) {
        return yield* RepoError.make({ path: "git", message: "git did not name the clone's common dir" })
      }
      return found.value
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
      const lines = yield* Effect.forEach(
        entries,
        (entry) =>
          ToldEntry.FromJson.encodeEffect(entry).pipe(
            Effect.mapError((failure) => RepoError.make({ path: file, message: failure.message }))
          ),
        { concurrency: 1 }
      )
      const beside = `${file}.writing`
      yield* repo.write(
        beside,
        A.join(
          A.map(lines, (line) => `${line}\n`),
          ""
        )
      )
      yield* fs
        .rename(beside, file)
        .pipe(Effect.mapError((failure) => RepoError.make({ path: file, message: failure.message })))
    })
    return ToldRecord.of({ read, write })
  }).pipe(Layer.effect(ToldRecord))
}
