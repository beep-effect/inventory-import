/**
 * The edit hook's record: one line a call, appended to `<git common dir>/beep/edit-hook.ndjson`, the one file every
 * worktree of the clone shares. The one thing not to break: appending never fails the hook, and a line holds law names
 * and counts, never a path or code.
 *
 * **Details**
 *
 * Past 2 MiB, about eight thousand lines, the file is moved to `edit-hook.1.ndjson`, replacing the one before, and a
 * new one is started, so the record keeps at most about 4 MiB. Where the record is is the layer's to say: the clone's
 * own file (`layer`), a file given (`layerAt`, for a test's own folder), or none (`layerNone`).
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { EditRecord } from "./EditOnce.schema.ts"

/**
 * What the edit hook asks of its record.
 *
 * @category services
 */
export interface EditRecordsShape {
  /**
   * Appends one line: the record encoded as JSON, in one write to the file opened for appending, so a line another
   * agent's hook appends at the same moment never cuts into it. A line that cannot be written is dropped.
   */
  readonly append: (record: EditRecord) => Effect.Effect<void>
}

/** The size past which the record is moved aside and a new one started. */
const recordLimit = ByteSize.mebibytes(2)

/**
 * The clone's record file: `beep/edit-hook.ndjson` in the git common dir of the checkout the repository is in; none
 * when git cannot name that dir.
 */
const cloneRecordFile = Effect.fn("EditRecords.cloneRecordFile")(function* (): Effect.fn.Return<
  O.Option<string>,
  RepoError,
  Repo | Path.Path
> {
  const repo = yield* Repo
  const path = yield* Path.Path
  const answer = yield* repo.run("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: repo.root })
  const common = Str.trim(answer.stdout)
  if (answer.code !== 0 || Str.isEmpty(common)) return O.none()
  return O.some(path.join(common, "beep", "edit-hook.ndjson"))
})

/** Where a full record is moved: `edit-hook.1.ndjson` beside `edit-hook.ndjson`. */
const archiveOf = Str.replace(/(\.ndjson)?$/, ".1.ndjson")

/** The members of `EditRecords` over the record's file: none, and every line is dropped. */
const editRecordsAt = Effect.fn("EditRecords.editRecordsAt")(function* (
  file: O.Option<string>
): Effect.fn.Return<EditRecordsShape, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  /** Moves a file past the limit aside, replacing the one moved before; best effort, as two hooks may race to it. */
  const rotated = (to: string): Effect.Effect<void> =>
    fs.stat(to).pipe(
      Effect.option,
      Effect.flatMap((info) =>
        O.exists(info, ({ size }) => ByteSize.isGreaterThan(size, recordLimit))
          ? fs.rename(to, archiveOf(to))
          : Effect.void
      ),
      Effect.ignoreCause({ log: "Debug", message: "The edit hook's full record was not moved aside" })
    )
  const appended = Effect.fnUntraced(function* (at: {
    readonly to: string
    readonly record: EditRecord
  }): Effect.fn.Return<void, S.SchemaError | PlatformError.PlatformError> {
    const text = yield* EditRecord.FromJson.encodeEffect(at.record)
    yield* fs.makeDirectory(path.dirname(at.to), { recursive: true })
    yield* rotated(at.to)
    yield* fs.writeFileString(at.to, `${text}\n`, { flag: "a" })
  })
  const append: EditRecordsShape["append"] = (record) =>
    O.match(file, {
      onNone: () => Effect.void,
      onSome: (to) =>
        appended({ to, record }).pipe(
          Effect.catchCause((cause) => Effect.logDebug("The edit hook's record line was not written", cause))
        )
    })
  return { append }
})

/** The members of `EditRecords` over the clone's record file, found once when the layer is built. */
const cloneRecords = Effect.fn("EditRecords.cloneRecords")(function* (): Effect.fn.Return<
  EditRecordsShape,
  never,
  Repo | FileSystem.FileSystem | Path.Path
> {
  const file = yield* cloneRecordFile().pipe(
    Effect.catchCause((cause) =>
      Effect.logDebug("The edit hook's record has no file; no line is written", cause).pipe(Effect.as(O.none<string>()))
    )
  )
  return yield* editRecordsAt(file)
})

/**
 * The edit hook's record.
 *
 * @category services
 */
export class EditRecords extends Context.Service<EditRecords, EditRecordsShape>()($I.id("EditRecords")) {
  /**
   * The record of the clone the repository is in: `<git common dir>/beep/edit-hook.ndjson`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<EditRecords, never, Repo | FileSystem.FileSystem | Path.Path> =
    cloneRecords().pipe(Effect.map(EditRecords.of), Layer.effect(EditRecords))

  /**
   * The record in `file`, made with its folder at the first line: for a test, a file in its own folder.
   *
   * @category layers
   */
  static readonly layerAt = (file: string): Layer.Layer<EditRecords, never, FileSystem.FileSystem | Path.Path> =>
    editRecordsAt(O.some(file)).pipe(Effect.map(EditRecords.of), Layer.effect(EditRecords))

  /**
   * No record: every line is dropped. For a test that runs the hook and is not about its record.
   *
   * @category layers
   */
  static readonly layerNone: Layer.Layer<EditRecords> = Layer.sync(EditRecords, () => {
    const append: EditRecordsShape["append"] = () => Effect.void
    return EditRecords.of({ append })
  })
}
