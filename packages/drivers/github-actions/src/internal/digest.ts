/**
 * SHA digests of bytes held in memory and of files streamed from a `FileSystem`.
 *
 * **Details**
 *
 * Native crypto, because Effect's crypto offers neither a synchronous digest nor an incremental one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as PlatformError from "effect/PlatformError"
import * as Stream from "effect/Stream"
import * as Hex from "effect/encoding/Hex"

const { createHash } = process.getBuiltinModule("node:crypto")

/**
 * The raw SHA-256 of a string or byte array held in memory.
 *
 * **Example** (Hash in-memory bytes)
 *
 * ```ts
 * import { sha256 } from "./digest.ts"
 *
 * sha256("hello").length // => 32
 * ```
 *
 * @category converting
 */
export const sha256 = (value: string | Uint8Array): Uint8Array =>
  new Uint8Array(createHash("sha256").update(value).digest())

/**
 * The hex SHA-256 of a string or byte array held in memory.
 *
 * **Example** (Hash text as hexadecimal)
 *
 * ```ts
 * import { sha256Hex } from "./digest.ts"
 *
 * sha256Hex("hello") // => "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
 * ```
 *
 * @category converting
 */
export const sha256Hex = (value: string | Uint8Array): string => Hex.encode(createHash("sha256").update(value).digest())

/**
 * The raw digest of a file's bytes under `algorithm`, streamed rather than buffered. Raw, because a caller that folds
 * several file digests into one (`CacheKey.hashFiles`, byte-compatible with the runner's `hashFiles()`) hashes the
 * digest bytes, not their hex spelling.
 *
 * **Details**
 *
 * `algorithm` must be one `node:crypto` supports: every caller's grammar admits only `sha1`, `sha256`, `sha384` and
 * `sha512`, so `createHash` cannot throw.
 *
 * @category converting
 */
export const digestFile: {
  /**
   * Data-first: the file system, the file and the algorithm.
   *
   * **Example** (Digest a supplied byte stream)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   * import * as Stream from "effect/Stream"
   *
   * import { digestFile } from "./digest.ts"
   *
   * const fs = FileSystem.makeNoop({ stream: () => Stream.make(new TextEncoder().encode("hello")) })
   * Effect.runSync(digestFile(fs, "/hello.txt", "sha256")).length // => 32
   * ```
   */
  (fs: FileSystem.FileSystem, file: string, algorithm: string): Effect.Effect<Uint8Array, PlatformError.PlatformError>
  /**
   * Data-last: the file and the algorithm, giving a function of the file system.
   *
   * **Example** (Digest a supplied byte stream in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   * import * as Stream from "effect/Stream"
   *
   * import { digestFile } from "./digest.ts"
   *
   * const fs = FileSystem.makeNoop({ stream: () => Stream.make(new TextEncoder().encode("hello")) })
   * Effect.runSync(digestFile("/hello.txt", "sha256")(fs)).length // => 32
   * ```
   */
  (
    file: string,
    algorithm: string
  ): (fs: FileSystem.FileSystem) => Effect.Effect<Uint8Array, PlatformError.PlatformError>
} = dual(
  3,
  (
    fs: FileSystem.FileSystem,
    file: string,
    algorithm: string
  ): Effect.Effect<Uint8Array, PlatformError.PlatformError> =>
    Effect.suspend(() => {
      const accumulator = createHash(algorithm)
      return Stream.runForEach(fs.stream(file), (chunk) =>
        Effect.sync(() => {
          accumulator.update(chunk)
        })
      ).pipe(Effect.map(() => new Uint8Array(accumulator.digest())))
    })
)

/**
 * {@link digestFile} as a hexadecimal string.
 *
 * @category converting
 */
export const digestFileHex: {
  /**
   * Data-first: the file system, the file and the algorithm.
   *
   * **Example** (Encode a streamed digest as hexadecimal)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   * import * as Stream from "effect/Stream"
   *
   * import { digestFileHex } from "./digest.ts"
   *
   * const fs = FileSystem.makeNoop({ stream: () => Stream.make(new TextEncoder().encode("hello")) })
   * Effect.runSync(digestFileHex(fs, "/hello.txt", "sha256"))
   * // => "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
   * ```
   */
  (fs: FileSystem.FileSystem, file: string, algorithm: string): Effect.Effect<string, PlatformError.PlatformError>
  /**
   * Data-last: the file and the algorithm, giving a function of the file system.
   *
   * **Example** (Encode a streamed digest in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   * import * as Stream from "effect/Stream"
   *
   * import { digestFileHex } from "./digest.ts"
   *
   * const fs = FileSystem.makeNoop({ stream: () => Stream.make(new TextEncoder().encode("hello")) })
   * Effect.runSync(digestFileHex("/hello.txt", "sha256")(fs)).length // => 64
   * ```
   */
  (file: string, algorithm: string): (fs: FileSystem.FileSystem) => Effect.Effect<string, PlatformError.PlatformError>
} = dual(
  3,
  (fs: FileSystem.FileSystem, file: string, algorithm: string): Effect.Effect<string, PlatformError.PlatformError> =>
    Effect.map(digestFile(fs, file, algorithm), Hex.encode)
)
