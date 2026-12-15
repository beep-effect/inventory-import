/**
 * The in-memory file system the ExifTool tests run on: the service writes its `-config` file to a scoped temporary
 * file, which the in-memory volume does not make on its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

/** A scoped temporary file: an empty file inside a scoped temporary folder, both removed when the scope closes. */
const scopedTempFiles = (base: FileSystem.FileSystem): MemoryFileSystem.Faults => ({
  makeTempFileScoped: (options) =>
    base.makeTempDirectoryScoped({ directory: options?.directory, prefix: options?.prefix }).pipe(
      Effect.map((folder) => `${folder}/file`),
      Effect.tap((file) => base.writeFileString(file, ""))
    )
})

/**
 * An empty in-memory volume that makes scoped temporary files, with POSIX paths.
 *
 * @category layers
 */
export const MemoryFiles: Layer.Layer<FileSystem.FileSystem | MemoryFileSystem.Volume | Path.Path> = Layer.merge(
  MemoryFileSystem.layerWith({}, { faults: scopedTempFiles }),
  Path.layer
)
