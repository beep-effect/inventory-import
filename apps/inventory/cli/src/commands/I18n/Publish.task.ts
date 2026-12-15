/**
 * Install checked catalog translations while keeping a recoverable copy of every displaced original.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"

import { FileType } from "@beep/schema/FileType"

import { CommandFailed } from "../../Cli.errors.ts"
import { catalogFailure } from "./Catalog.task.ts"

interface Source {
  readonly path: string
  readonly original: string
}

interface Publication extends Source {
  readonly translated: string
}

interface Published {
  readonly path: string
  readonly original: string
}

const encoder = new TextEncoder()

const sourceChanged = (path: string) =>
  catalogFailure({ path, message: "This catalog source changed while its translations were being prepared" })

const checkSource = Effect.fn("I18n.checkPublicationSource")(function* ({
  source,
  at
}: {
  readonly source: Source
  readonly at: string
}): Effect.fn.Return<FileSystem.File.Info, CommandFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const changed = sourceChanged(source.path)
  const info = yield* fs.lstat(at).pipe(Effect.mapError(() => changed))
  if (!FileType.is.File(info.type)) return yield* changed
  const bytes = yield* fs.readFile(at).pipe(Effect.mapError(() => changed))
  if (!Eq.equals(bytes, encoder.encode(source.original))) return yield* changed
  return info
})

const clearRecovery = Effect.fn("I18n.clearPublicationRecovery")(function* (
  directory: string
): Effect.fn.Return<void, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs
    .remove(directory, { recursive: true })
    .pipe(
      Effect.catchTag("PlatformError", () =>
        Console.error(`Could not remove translation recovery directory: ${directory}`)
      )
    )
})

const publishOne = Effect.fn("I18n.publishCatalog")(function* (input: {
  readonly edit: Publication
  readonly sources: ReadonlyArray<Source>
  readonly published: Ref.Ref<ReadonlyArray<Published>>
}): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem | Path.Path> {
  const { edit, sources, published } = input
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const failed = (message: string) => catalogFailure({ path: edit.path, message })
  const directory = yield* fs
    .makeTempDirectory({ directory: path.dirname(edit.path), prefix: `.i18n-fill-${path.basename(edit.path)}-` })
    .pipe(Effect.mapError(() => failed("Could not prepare a private translation recovery directory")))
  const original = path.join(directory, "original")
  const candidate = path.join(directory, "translated")
  yield* fs.writeFileString(candidate, edit.translated, { flag: "wx", mode: 0o600 }).pipe(
    Effect.mapError(() => failed("Could not prepare the translated file")),
    Effect.tapError(() => clearRecovery(directory))
  )
  // The destination is inside our private directory. The rename captures whichever file stood at the live pathname.
  yield* fs
    .rename(edit.path, original)
    .pipe(
      Effect.mapError(() =>
        failed(`Could not capture the catalog for publication. Inspect ${directory} before retrying`)
      )
    )
  const installed = yield* Effect.gen(function* () {
    const metadata = yield* checkSource({ source: edit, at: original })
    yield* Effect.forEach(sources, (source) => checkSource({ source, at: source.path }), {
      concurrency: 1,
      discard: true
    })
    yield* fs
      .chmod(candidate, metadata.mode & 0o777)
      .pipe(Effect.mapError(() => failed("Could not preserve the catalog's permissions")))
    yield* fs
      .link(candidate, edit.path)
      .pipe(Effect.mapError(() => failed("Could not install the translation without replacing the live path")))
  }).pipe(Effect.result)
  if (Result.isSuccess(installed)) {
    yield* Ref.update(published, A.append({ path: edit.path, original }))
    yield* fs
      .remove(candidate)
      .pipe(
        Effect.catchTag("PlatformError", () =>
          Console.error(`Could not remove the staged translation link: ${candidate}`)
        )
      )
    return
  }
  // A new live pathname always wins. Keep the captured file named in the private directory if restoring it conflicts.
  const restored = yield* fs.link(original, edit.path).pipe(Effect.result)
  if (Result.isFailure(restored)) {
    return yield* CommandFailed.make({
      message: `${installed.failure.message}. The live path was left alone. The captured file is at ${original}`
    })
  }
  yield* clearRecovery(directory)
  return yield* installed.failure
}, Effect.uninterruptible)

/**
 * Publish checked translations and stop on the first conflict.
 *
 * **Details**
 *
 * Each replacement is installed as a complete file by linking into an empty pathname. If the captured bytes differ,
 * the original is linked back only if the pathname is still empty. If another save occupies it, the capture stays in
 * the reported recovery directory. Every completed replacement keeps a named original there, including on success,
 * so a later write through an already-open handle has a pathname. Once those edits have been reconciled and the
 * original is no longer needed, the operator can remove the directory named in the receipt.
 *
 * **Gotchas**
 *
 * The live pathname can be briefly absent during a replacement. Already-open handles can still write to the retained
 * original, so the recovery link must stay until those writers are done. The command does not make all replacements
 * visible at once or guarantee persistence across a machine failure.
 *
 * @category programs
 */
export const publishTranslations = Effect.fn("I18n.publishTranslations")(function* (input: {
  readonly files: ReadonlyArray<Publication>
  readonly sources: ReadonlyArray<Source>
}): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem | Path.Path> {
  for (const source of [...input.files, ...input.sources]) {
    yield* checkSource({ source, at: source.path })
  }
  const published = yield* Ref.make<ReadonlyArray<Published>>([])
  yield* Effect.forEach(input.files, (edit) => publishOne({ edit, sources: input.sources, published }), {
    concurrency: 1,
    discard: true
  }).pipe(
    Effect.onExit((exit) =>
      published.pipe(
        Ref.get,
        Effect.flatMap((files) => {
          if (A.isReadonlyArrayEmpty(files)) return Effect.void
          const finished = Exit.isSuccess(exit)
          const heading = finished
            ? "Original catalogs retained. Reconcile any edits before removing their recovery directories."
            : "Translation publication stopped after installing these complete files. Their originals were retained."
          const receipt = A.join([heading, ...A.map(files, (file) => `${file.path}: ${file.original}`)], "\n")
          return finished ? Console.log(receipt) : Console.error(receipt)
        })
      )
    )
  )
})
