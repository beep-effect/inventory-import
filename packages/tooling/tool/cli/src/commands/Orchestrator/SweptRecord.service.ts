/**
 * The last sweep sent to the role's holder, one file in the git common dir beside the record `ToldRecord` keeps, so
 * `sweep --deliver` can stay silent while nothing in the sweep changed.
 *
 * **Details**
 *
 * Must not break: a file that is missing, cannot be read or does not decode is no record, so the next sweep is sent
 * rather than kept back. It holds one delivery. The one before is removed ahead of a send and never put back, so a pass
 * that ends between the send and its record leaves none rather than one that is out of date. The new text is never
 * staged in the checkout, since that can lie on another file system.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { commonDirFile, replaceCommonDirFile } from "../Hook/EditRecords.service.ts"
import { SweptEntry } from "./Wake.schema.ts"

/**
 * The record's contract.
 *
 * @category services
 */
export interface SweptRecordShape {
  /** The last sweep sent; none when no readable record is there. */
  readonly read: Effect.Effect<O.Option<SweptEntry>>
  /** Removes the record, ahead of a send that will make it out of date; one that is not there is not an error. */
  readonly forget: Effect.Effect<void, RepoError>
  /** Writes this delivery over the one before. */
  readonly write: (entry: SweptEntry) => Effect.Effect<void, RepoError>
}

/**
 * The record of the last sweep sent to the role's holder.
 *
 * @category services
 */
export class SweptRecord extends Context.Service<SweptRecord, SweptRecordShape>()($I.id("SweptRecord")) {
  /**
   * The clone's record: one JSON file in the git common dir of the checkout the repository is in.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<SweptRecord, never, Repo | FileSystem.FileSystem> = Effect.gen(function* () {
    const repo = yield* Repo
    const fs = yield* FileSystem.FileSystem
    const place = commonDirFile("swept.json").pipe(
      Effect.provideService(Repo, repo),
      Effect.flatMap(
        O.match({
          onNone: () =>
            Effect.fail(RepoError.make({ path: "git", message: "git did not name the clone's common dir" })),
          onSome: Effect.succeed
        })
      )
    )
    const read: SweptRecordShape["read"] = place.pipe(
      Effect.flatMap(repo.text),
      Effect.option,
      Effect.map(O.flatMap(SweptEntry.FromJson.decodeOption)),
      Effect.withSpan("SweptRecord.read")
    )
    const forget: SweptRecordShape["forget"] = place.pipe(
      Effect.flatMap(repo.remove),
      Effect.withSpan("SweptRecord.forget")
    )
    const write: SweptRecordShape["write"] = Effect.fn("SweptRecord.write")(function* (
      entry: SweptEntry
    ): Effect.fn.Return<void, RepoError> {
      const file = yield* place
      const text = yield* SweptEntry.FromJson.encodeEffect(entry).pipe(
        Effect.mapError((failure) => RepoError.make({ path: file, message: failure.message }))
      )
      yield* replaceCommonDirFile({ file, text: `${text}\n` }).pipe(
        Effect.provideService(Repo, repo),
        Effect.provideService(FileSystem.FileSystem, fs)
      )
    })
    return SweptRecord.of({ read, forget, write })
  }).pipe(Layer.effect(SweptRecord))
}
