/**
 * In-memory hosts the write-path tests can inspect after a program has run.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Layer from "effect/Layer"
import * as PlatformError from "effect/PlatformError"

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { TestFailure } from "./TestFailure.ts"

/**
 * A volume the write-path tests can inspect, and the directories `makeDirectory` was asked to create.
 *
 * @category models
 */
export interface RecordingFs {
  readonly layer: Layer.Layer<FileSystem.FileSystem>
  readonly mkdirs: ReadonlyArray<string>
  readonly volume: MemoryFileSystem.VolumeShape
}

/**
 * A volume seeded with `seed` whose `makeDirectory` is recorded and then carried out.
 *
 * **Details**
 *
 * The record is taken when the call runs, never when it is built: the in-memory file system defers every handler.
 *
 * @category constructors
 */
export const recordingFs = (seed: MemoryFileSystem.Seed): RecordingFs => {
  const mkdirs: Array<string> = []
  const handle = MemoryFileSystem.makeSync(seed, {
    faults: {
      makeDirectory: (path) => {
        mkdirs.push(path)
        return undefined
      }
    }
  })
  return { layer: handle.layer, volume: handle.volume, mkdirs }
}

/**
 * A read-only host: every write fails with the `PlatformError` Node's adapter reports for `EROFS`, and a
 * `makeDirectory` call is a defect, so a `write` that starts making directories fails its test.
 *
 * @category constructors
 */
export const hostileFs = (): RecordingFs => {
  const handle = MemoryFileSystem.makeSync(
    {},
    {
      faults: {
        writeFile: (path) =>
          Effect.fail(
            PlatformError.systemError({
              _tag: "Unknown",
              module: "FileSystem",
              method: "writeFile",
              syscall: "open",
              pathOrDescriptor: path,
              description: "EROFS: read-only file system"
            })
          ),
        makeDirectory: MemoryFileSystem.die(
          TestFailure.make({ message: "hostileFs: makeDirectory must never be called" })
        )
      }
    }
  )
  return { layer: handle.layer, volume: handle.volume, mkdirs: [] }
}
