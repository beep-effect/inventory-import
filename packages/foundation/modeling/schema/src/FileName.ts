// Vendored from beep-effect aeeca4c81468:packages/foundation/modeling/schema/src/FileName.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
/**
 * Portable file-name schema helpers for strings shaped like `basename.ext`.
 *
 * **Details**
 *
 * The basename must be non-empty and may include additional dots, while the
 * final extension segment must be one of the known {@link FileExtension}
 * values.
 *
 * **Example** (Decode basename with extension)
 *
 * ```ts import.meta.vitest name="Decode basename with extension"
 * import * as S from "effect/Schema";
 * import { FileName } from "@beep/schema/FileName";
 *
 * const decodeFileName = S.decodeUnknownSync(FileName);
 *
 * decodeFileName("readme.txt");
 * decodeFileName("archive.tar.gz");
 * ```
 *
 * @packageDocumentation
 * @since 0.0.0
 */

import * as A from "effect/Array";
import { flow, pipe } from "effect/Function";
import * as O from "effect/Option";
import * as P from "effect/Predicate";
import * as S from "effect/Schema";
import * as Str from "effect/String";
import { FileExtension } from "./FileExtension.ts";
import { HasNullByte, UsesPosixSeparator, UsesWindowsSeparator } from "./FilePath/index.ts";
import { $I } from "./internal/identity.ts";


const isHasNullByte = S.is(HasNullByte);
const isFileExtension = S.is(FileExtension);
const isNonEmptyString = S.is(S.NonEmptyString);
const isUsesPosixSeparator = S.is(UsesPosixSeparator);
const isUsesWindowsSeparator = S.is(UsesWindowsSeparator);

const fileNameLastDotIndex = (value: string): number =>
  pipe(
    Str.lastIndexOf(".")(value),
    O.getOrElse(() => -1)
  );

const fileNameStem = (value: string): string => {
  const index = fileNameLastDotIndex(value);
  return index < 0 ? "" : pipe(value, Str.slice(0, index));
};

const fileNameExtension = (value: string): string => {
  const index = fileNameLastDotIndex(value);
  return index < 0 ? "" : pipe(value, Str.slice(index + 1));
};

const FileNameChecks = S.makeFilterGroup(
  [
    S.makeFilter(
      flow(fileNameStem, isNonEmptyString),
      {
        title: "File Name Stem Non Empty",
        description: "A file name with a non-empty stem before the final extension separator.",
        message: "File name stems must not be empty",
      }
    ),
    S.makeFilter(
      flow(fileNameStem, P.not(isHasNullByte)),
      {
        title: "File Name Stem No Null Byte",
        description: "A file-name stem without embedded NUL bytes.",
        message: "File name stems must not contain embedded NUL bytes",
      }
    ),
    S.makeFilter(
      flow(fileNameStem, P.not(isUsesPosixSeparator)),
      {
        title: "File Name Stem No Posix Separator",
        description: "A file-name stem that does not contain the POSIX path separator /.",
        message: "File name stems must not contain /",
      }
    ),
    S.makeFilter(
      flow(fileNameStem, P.not(isUsesWindowsSeparator)),
      {
        title: "File Name Stem No Windows Separator",
        description: "A file-name stem that does not contain the Windows path separator \\.",
        message: "File name stems must not contain \\",
      }
    ),
    S.makeFilter(
      flow(fileNameExtension, isFileExtension),
      {
        arbitraryConstraint: {
          patterns: [{ source: `^[a-zA-Z0-9_-]{1,16}\\.(?:${A.join(FileExtension.literals, "|")})/**
 * Portable file-name schema helpers for strings shaped like `basename.ext`.
 *
 * **Details**
 *
 * The basename must be non-empty and may include additional dots, while the
 * final extension segment must be one of the known {@link FileExtension}
 * values.
 *
 * **Example** (Decode basename with extension)
 *
 * ```ts import.meta.vitest name="Decode basename with extension"
 * import * as S from "effect/Schema";
 * import { FileName } from "@beep/schema/FileName";
 *
 * const decodeFileName = S.decodeUnknownSync(FileName);
 *
 * decodeFileName("readme.txt");
 * decodeFileName("archive.tar.gz");
 * ```
 *
 * @packageDocumentation
 * @since 0.0.0
 */

import * as A from "effect/Array";
import { flow, pipe } from "effect/Function";
import * as O from "effect/Option";
import * as P from "effect/Predicate";
import * as S from "effect/Schema";
import * as Str from "effect/String";
import { FileExtension } from "./FileExtension.ts";
import { HasNullByte, UsesPosixSeparator, UsesWindowsSeparator } from "./FilePath/index.ts";
import { $I } from "./internal/identity.ts";


const isHasNullByte = S.is(HasNullByte);
const isFileExtension = S.is(FileExtension);
const isNonEmptyString = S.is(S.NonEmptyString);
const isUsesPosixSeparator = S.is(UsesPosixSeparator);
const isUsesWindowsSeparator = S.is(UsesWindowsSeparator);

const fileNameLastDotIndex = (value: string): number =>
  pipe(
    Str.lastIndexOf(".")(value),
    O.getOrElse(() => -1)
  );

const fileNameStem = (value: string): string => {
  const index = fileNameLastDotIndex(value);
  return index < 0 ? "" : pipe(value, Str.slice(0, index));
};

const fileNameExtension = (value: string): string => {
  const index = fileNameLastDotIndex(value);
  return index < 0 ? "" : pipe(value, Str.slice(index + 1));
};

const FileNameChecks = S.makeFilterGroup(
  [
    S.makeFilter(
      flow(fileNameStem, isNonEmptyString),
      {
        title: "File Name Stem Non Empty",
        description: "A file name with a non-empty stem before the final extension separator.",
        message: "File name stems must not be empty",
      }
    ),
    S.makeFilter(
      flow(fileNameStem, P.not(isHasNullByte)),
      {
        title: "File Name Stem No Null Byte",
        description: "A file-name stem without embedded NUL bytes.",
        message: "File name stems must not contain embedded NUL bytes",
      }
    ),
    S.makeFilter(
      flow(fileNameStem, P.not(isUsesPosixSeparator)),
      {
        title: "File Name Stem No Posix Separator",
        description: "A file-name stem that does not contain the POSIX path separator /.",
        message: "File name stems must not contain /",
      }
    ),
    S.makeFilter(
      flow(fileNameStem, P.not(isUsesWindowsSeparator)),
      {
        title: "File Name Stem No Windows Separator",
        description: "A file-name stem that does not contain the Windows path separator \\.",
        message: "File name stems must not contain \\",
      }
    ),
    S.makeFilter(
      flow(fileNameExtension, isFileExtension),
      , flags: "" }],
        },
        title: "File Name Known Extension",
        description: "A file name whose final extension segment is a known file extension.",
        message: "File names must end with a known file extension",
      }
    ),
  ],
  {
    title: "File Name",
    description: "Checks for a portable file name with a non-empty stem and known final extension.",
  }
);

/**
 * Schema for portable file names with a non-empty basename and known file extension.
 *
 * **Details**
 *
 * This schema follows the same portability policy as {@link FilePath}: it
 * rejects universal filename hazards such as path separators and embedded NUL
 * bytes while still allowing names that are valid on at least one major
 * operating system.
 *
 * **Example** (Decode portable file names)
 *
 * ```ts import.meta.vitest name="Decode portable file names"
 * import * as S from "effect/Schema";
 * import { FileName } from "@beep/schema/FileName";
 *
 * const decodeFileName = S.decodeUnknownSync(FileName);
 *
 * decodeFileName("photo.png");
 * decodeFileName(".cache.png");
 * ```
 *
 * @category validation
 * @since 0.0.0
 */
const FileNameSchema = S.String.check(FileNameChecks).pipe(
  $I.annotate("FileName", {
    description: "A portable file name in the format basename.ext.",
    documentation:
      "Requires a non-empty basename before the final dot, allows additional dots in the basename, and validates the final extension against FileExtension.",
  })
);

/**
 * Portable file name schema.
 *
 * **Example** (Decode a file name)
 *
 * ```ts
 * import { FileName } from "@beep/schema/FileName"
 * import * as S from "effect/Schema"
 *
 * const fileName = S.decodeUnknownSync(FileName)("readme.txt")
 * console.log(fileName)
 * ```
 *
 * @category validation
 * @since 0.0.0
 */
export const FileName: S.Codec<`${string}.${string}`, `${string}.${string}`> = FileNameSchema as unknown as S.Codec<
  `${string}.${string}`,
  `${string}.${string}`
>;

/**
 * Type for {@link FileName}.
 *
 * **Example** (Type a decoded file name)
 *
 * ```ts import.meta.vitest name="Type a decoded file name"
 * import * as S from "effect/Schema"
 * import { FileName } from "@beep/schema/FileName"
 *
 * const file: FileName = S.decodeUnknownSync(FileName)("readme.txt")
 * file // => "readme.txt"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export type FileName = typeof FileName.Type;
