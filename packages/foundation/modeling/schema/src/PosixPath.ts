// Vendored from beep-effect aeeca4c81468:packages/foundation/modeling/schema/src/PosixPath.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
/**
 * Shared schema helpers for POSIX-normalized path strings.
 *
 * @since 0.0.0
 * @packageDocumentation
 */

import * as Str from "@beep/utils/Str";
import { identity } from "effect/Function";
import * as Result from "effect/Result";
import * as S from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";
import { $I } from "./internal/identity.ts";

const POSIX_PATH_PATTERN = /^[^\\]*$/;

/**
 * Branded schema for path strings using only POSIX `/` separators.
 *
 * **Example** (Decode absolute POSIX path)
 *
 * ```ts import.meta.vitest name="Decode absolute POSIX path"
 * import * as S from "effect/Schema"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const p = S.decodeUnknownSync(PosixPath)("/usr/local/bin")
 * p // => "/usr/local/bin"
 * ```
 *
 * @category validation
 * @since 0.0.0
 */
export const PosixPath = S.String.check(S.isPattern(POSIX_PATH_PATTERN)).pipe(
  S.brand("PosixPath"),
  $I.annotate("PosixPath", {
    description: "Path string normalized to use '/' separators only.",
  })
);

/**
 * Type for {@link PosixPath}.
 *
 * **Example** (Typed home directory path)
 *
 * ```ts import.meta.vitest name="Typed home directory path"
 * import * as S from "effect/Schema"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const dir: PosixPath = S.decodeUnknownSync(PosixPath)("/srv/inventory")
 * dir // => "/srv/inventory"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export type PosixPath = typeof PosixPath.Type;

/**
 * Schema transformation that converts native file-system paths (with backslashes) to POSIX separators.
 *
 * **Example** (Convert Windows path separators)
 *
 * ```ts import.meta.vitest name="Convert Windows path separators"
 * import * as S from "effect/Schema"
 * import { NativePathToPosixPath } from "@beep/schema/PosixPath"
 *
 * const p = S.decodeUnknownSync(NativePathToPosixPath)("C:\\Data\\docs")
 * p // => "C:/Data/docs"
 * ```
 *
 * @category validation
 * @since 0.0.0
 */
export const NativePathToPosixPath = S.String.pipe(
  S.decodeTo(
    PosixPath,
    SchemaTransformation.transform({
      decode: Str.replaceAll("\\", "/"),
      encode: identity,
    })
  ),
  $I.annotate("NativePathToPosixPath", {
    description: "Schema transformation that normalizes native path separators to posix format.",
  })
);

/**
 * {@inheritDoc NativePathToPosixPath}
 * @category models
 * @since 0.0.0
 */
export type NativePathToPosixPath = typeof NativePathToPosixPath.Type;

const schemaIssueToError = (cause: S.SchemaError | S.SchemaError["issue"]): S.SchemaError =>
  cause instanceof S.SchemaError ? cause : new S.SchemaError(cause);

/**
 * Normalize a file-system path string to POSIX separators.
 *
 * **Example** (Normalize backslash path string)
 *
 * ```ts import.meta.vitest name="Normalize backslash path string"
 * import { normalizePath } from "@beep/schema/PosixPath"
 *
 * const p = normalizePath("src\\lib\\index.ts")
 * p // => "src/lib/index.ts"
 * ```
 *
 * @param value - Input path string that may contain native separators.
 * @returns Path string normalized to POSIX separators.
 * @category utilities
 * @since 0.0.0
 */
export const normalizePath = (value: string): PosixPath =>
  Result.getOrThrowWith(S.decodeResult(NativePathToPosixPath)(value), schemaIssueToError);
