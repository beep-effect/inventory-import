/**
 * The absolute-path predicates and schemas the XDG reads share, public so
 * callers that keep a Windows rung beside `XdgBase` test roots the same way.
 *
 * **Details**
 *
 * Two meanings of "absolute" live here, built from the same two patterns so
 * they cannot drift apart. The `$XDG_*` variables admit only a POSIX path, the
 * one form the spec defines, which is {@link AbsolutePosixPath}. `$HOME` (in
 * `Xdg.layer`) and the `AppDirs` overrides can name a Windows directory, so
 * they take {@link AbsolutePath}: a POSIX root, a drive root or a UNC share.
 * {@link isAbsoluteWin32} is the one Windows-root predicate: a drive letter
 * followed by either separator, or any two leading separators (`\\`, `//`,
 * or a mix of the two), as Windows itself reads a UNC prefix.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const posixAbsolute = /^\//

const win32Absolute = /^(?:[A-Za-z]:[\\/]|[\\/]{2})/

/**
 * Whether a value is an absolute POSIX path, the only form the XDG spec admits.
 *
 * **Details**
 *
 * Checks the first character only: no trimming, no normalization. A value
 * with leading whitespace is relative, as it is to `systemd-path`.
 *
 * **Example** (Check XDG values)
 *
 * ```ts
 * import { isAbsolutePosix } from "@beep/xdg/Absolute"
 *
 * isAbsolutePosix("/srv/ada") // => true
 * isAbsolutePosix(" /srv/ada") // => false
 * ```
 *
 * @category predicates
 */
export const isAbsolutePosix = (value: string): boolean => posixAbsolute.test(value)

/**
 * Whether a value is an absolute Windows path: a drive root or a UNC share.
 *
 * **Details**
 *
 * A drive root is a letter, a colon and either separator (`C:\`, `C:/`); a
 * drive-relative `C:dir` does not count. A UNC share is any two leading
 * separators, `\\`, `//` or a mix of the two; one leading separator does not count.
 *
 * **Example** (Check Windows values)
 *
 * ```ts
 * import { isAbsoluteWin32 } from "@beep/xdg/Absolute"
 *
 * isAbsoluteWin32("C:\\Users\\ada") // => true
 * isAbsoluteWin32("Users\\ada") // => false
 * isAbsoluteWin32("//server/share") // => true
 * isAbsoluteWin32("C:relative") // => false
 * ```
 *
 * @category predicates
 */
export const isAbsoluteWin32 = (value: string): boolean => win32Absolute.test(value)

/**
 * The absolute-path pattern of either platform: a POSIX root, a drive root or a UNC share.
 *
 * **Details**
 *
 * The alternation of the two patterns behind {@link isAbsolutePosix} and
 * {@link isAbsoluteWin32}, built from their sources, as a pattern so a schema
 * check built on it also drives arbitrary generation.
 *
 * **Example** (Check values of either platform)
 *
 * ```ts
 * import { absolutePathPattern } from "@beep/xdg/Absolute"
 *
 * absolutePathPattern.test("/srv/ada") // => true
 * absolutePathPattern.test("D:/data") // => true
 * absolutePathPattern.test("relative") // => false
 * ```
 *
 * @category constants
 */
export const absolutePathPattern: RegExp = new RegExp(`${posixAbsolute.source}|${win32Absolute.source}`)

/**
 * An absolute POSIX path.
 *
 * **Details**
 *
 * The form an `$XDG_*` value must take to count. A refused value reads
 * "Expected an absolute path".
 *
 * **Example** (Validate an XDG value)
 *
 * ```ts
 * import { AbsolutePosixPath } from "@beep/xdg/Absolute"
 *
 * AbsolutePosixPath.is("/var/state") // => true
 * AbsolutePosixPath.is("C:\\state") // => false
 * ```
 *
 * @see {@link AbsolutePosixPath.Encoded} for the absolute posix path supplied as a string
 * @category models
 */
export const AbsolutePosixPath = S.String.check(
  S.isPattern(posixAbsolute, {
    description: "An XDG base directory value is an absolute POSIX path.",
    expected: "an absolute path"
  })
).pipe(
  $I.annotate("AbsolutePosixPath", { description: "An absolute POSIX path." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type AbsolutePosixPath = typeof AbsolutePosixPath.Type

export declare namespace AbsolutePosixPath {
  /**
   * {@link AbsolutePosixPath} as it is encoded.
   *
   * @see {@link AbsolutePosixPath} for the schema that checks the absolute posix path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An absolute path of either platform.
 *
 * **Details**
 *
 * What `$HOME` in `Xdg.layer` and an `AppDirs` override must be: a POSIX
 * path, a Windows drive root or a UNC share. A refused value reads
 * "Expected an absolute path".
 *
 * **Example** (Validate a HOME or an override)
 *
 * ```ts
 * import { AbsolutePath } from "@beep/xdg/Absolute"
 *
 * AbsolutePath.is("/srv/ada") // => true
 * AbsolutePath.is("\\\\server\\share") // => true
 * AbsolutePath.is("relative") // => false
 * ```
 *
 * @see {@link AbsolutePath.Encoded} for the absolute path supplied as a string
 * @category models
 */
export const AbsolutePath = S.String.check(
  S.isPattern(absolutePathPattern, {
    description: "An absolute POSIX path, a Windows drive root or a UNC share.",
    expected: "an absolute path"
  })
).pipe(
  $I.annotate("AbsolutePath", { description: "An absolute path of either platform." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type AbsolutePath = typeof AbsolutePath.Type

export declare namespace AbsolutePath {
  /**
   * {@link AbsolutePath} as it is encoded.
   *
   * @see {@link AbsolutePath} for the schema that checks the absolute path supplied as a string
   * @category models
   */
  export type Encoded = string
}
