/**
 * The kinds of entry a file system reports, as `effect/FileSystem` names them in `File.Type`: one kit, so code tells a
 * file from a directory through the schema, never by comparing the word by hand.
 *
 * @packageDocumentation
 */

import { $I } from "./internal/identity.ts"
import { LiteralKit } from "./LiteralKit/index.ts"

/**
 * The kind of a file-system entry, the words of `FileSystem.File.Type`.
 *
 * **When to use**
 *
 * Wherever code reads `type` from a `FileSystem.File.Info` (from `stat`, `lstat` or a walk) and asks which kind it
 * is: `FileType.is.File(info.type)`, `FileType.anyOf(["File", "SymbolicLink"])(info.type)` or `FileType.match`.
 *
 * **Details**
 *
 * The members are exactly the words `effect/FileSystem` declares, in its order, so the kit's type and
 * `FileSystem.File.Type` are each assignable to the other and an `info.type` goes to the kit's guards as it is.
 *
 * **Example** (Tell a regular file from a directory)
 *
 * ```ts
 * import { FileType } from "@beep/schema/FileType"
 *
 * FileType.is.File("File") // => true
 * FileType.is.File("Directory") // => false
 * ```
 *
 * @category schemas
 */
// literal-case: effect/FileSystem's File.Type, which this kit must equal word for word
export const FileType = LiteralKit([
  "File",
  "Directory",
  "SymbolicLink",
  "BlockDevice",
  "CharacterDevice",
  "FIFO",
  "Socket",
  "Unknown"
]).pipe(
  $I.annotate("FileType", { description: "The kind of a file-system entry, as effect/FileSystem reports it" })
)

/**
 * The decoded kind of a file-system entry, the same words as `FileSystem.File.Type`.
 *
 * **Example** (Take an entry's kind from effect's file info)
 *
 * ```ts
 * import type { FileType } from "@beep/schema/FileType"
 * import type * as FileSystem from "effect/FileSystem"
 *
 * const kindOf = (info: FileSystem.File.Info): FileType => info.type
 * console.log(kindOf)
 * ```
 *
 * @category models
 */
export type FileType = typeof FileType.Type

export declare namespace FileType {
  /**
   * `FileType` as it is written: the same words.
   *
   * **Example** (Write a kind as text)
   *
   * ```ts
   * import type { FileType } from "@beep/schema/FileType"
   *
   * const written: FileType.Encoded = "Directory"
   * console.log(written)
   * ```
   *
   * @category models
   */
  export type Encoded =
    | "File"
    | "Directory"
    | "SymbolicLink"
    | "BlockDevice"
    | "CharacterDevice"
    | "FIFO"
    | "Socket"
    | "Unknown"
}
