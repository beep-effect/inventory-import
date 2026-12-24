/**
 * The platforms a glob pattern may be read for. Only `win32` changes how a pattern matches; `posix` is the default,
 * and the platform is never read from the running process.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The twelve accepted glob platforms; only win32 changes matching behavior, and posix is the default.
 *
 * **Example** (Validate target platforms)
 *
 * ```ts
 * import { Platform } from "@beep/glob/Platform"
 * import * as S from "effect/Schema"
 *
 * S.is(Platform)("posix") // => true
 * S.is(Platform)("win32") // => true
 * S.is(Platform)("unknown") // => false
 * ```
 *
 * @see {@link Platform.Encoded} for the input alternatives including `"posix"` and `"aix"`
 * @category models
 */
// literal-case: the platform names Node's process.platform reports, read as written
export const Platform = LiteralKit([
  "posix",
  "aix",
  "android",
  "darwin",
  "freebsd",
  "haiku",
  "linux",
  "openbsd",
  "sunos",
  "win32",
  "cygwin",
  "netbsd"
]).pipe(
  $I.annotate("Platform", {
    description: "The twelve accepted glob platforms; only win32 changes matching behavior, and posix is the default."
  })
)
export type Platform = typeof Platform.Type

export declare namespace Platform {
  /**
   * `Platform` as it is encoded.
   *
   * @see {@link Platform} for the schema that distinguishes the cases including `"posix"` and `"aix"`
   * @category models
   */
  export type Encoded =
    | "posix"
    | "aix"
    | "android"
    | "darwin"
    | "freebsd"
    | "haiku"
    | "linux"
    | "openbsd"
    | "sunos"
    | "win32"
    | "cygwin"
    | "netbsd"
}
