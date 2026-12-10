/**
 * Internal module `patterns` for `@beep/markdown`.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Str from "effect/String"

// Anchored and forward matching without slicing the subject.
//
// Upstream matches with `re.exec(this.subject.slice(this.pos))`. That is
// correct and, on a 12 MB pathological input, quadratic on its own: every
// attempt materializes the remainder of the subject before the regex engine
// looks at a single character. Sticky and global clones with `lastIndex` do
// the same matching against the original string and copy nothing.
//
// Each operation owns a fresh clone, so its mutable `lastIndex` cannot
// interfere with another operation using the same source pattern.
//
// It also owns `unitAt`, the one character read the inline scanners use in
// their inner loops: an index read rather than an `Option`-returning
// `effect/String` call, so a per-character read allocates nothing.
//
// Leaf module: imports no other module of this package.

const reCursorFlags = /[gy]/g

const clone: {
  (pattern: RegExp, flag: "y" | "g", dropCaret: boolean): RegExp
  (flag: "y" | "g", dropCaret: boolean): (pattern: RegExp) => RegExp
} = dual(3, (pattern: RegExp, flag: "y" | "g", dropCaret: boolean): RegExp => {
  // A leading `^` and the `y` flag say the same thing, but together they say
  // "start of the SUBJECT", which is not what an anchored match at a cursor
  // means. The caret goes; stickiness carries the anchoring.
  const source = dropCaret && Str.startsWith("^")(pattern.source) ? Str.slice(1)(pattern.source) : pattern.source
  return new RegExp(source, `${Str.replace(reCursorFlags, "")(pattern.flags)}${flag}`)
})

/**
 * The sticky twin of `pattern`, anchored at `lastIndex`.
 *
 * **Details**
 *
 * A fresh clone replaces global or sticky flags with the sticky flag and drops
 * a leading caret so anchoring applies at the cursor rather than the start of
 * the subject. Its mutable `lastIndex` is independent of the source pattern.
 *
 * **Example** (Match at a cursor after dropping the leading caret)
 *
 * ```ts
 * import { stickyOf } from "./patterns.ts"
 *
 * const pattern = stickyOf(/^word/)
 * pattern.lastIndex = 2
 * void (pattern.exec("a word")?.[0])
 * ```
 *
 * @category combinators
 */
export const stickyOf = (pattern: RegExp): RegExp => clone(pattern, "y", true)

/**
 * The global twin of `pattern`, searching forward from `lastIndex`.
 *
 * **Details**
 *
 * A fresh clone replaces global or sticky flags with the global flag, keeping
 * the source pattern's leading caret and other flags. Its mutable `lastIndex`
 * is independent of the source pattern.
 *
 * **Example** (Search beyond the current cursor)
 *
 * ```ts
 * import { globalOf } from "./patterns.ts"
 *
 * const pattern = globalOf(/word/)
 * pattern.lastIndex = 1
 * void (pattern.exec("a word")?.index)
 * ```
 *
 * @category combinators
 */
export const globalOf = (pattern: RegExp): RegExp => clone(pattern, "g", false)

/**
 * The UTF-16 code unit at `index` as a one-character string, or `""` when
 * `index` is outside `subject`.
 *
 * **Details**
 *
 * The scanners' per-character read. It is `String.prototype.charAt` without
 * the method call: an index read with the end-of-input guard, which never
 * allocates an `Option`. A lone surrogate comes back as itself, exactly the
 * unit `charAt` returns, so code-point decisions stay with the callers.
 *
 * **Gotchas**
 *
 * The `""` guard is load-bearing: a regex tested against the unguarded read
 * would test the string `"undefined"`.
 *
 * @category combinators
 */
export const unitAt: {
  /**
   * Data-first: read the UTF-16 code unit at `index` in `subject`.
   *
   * **Example** (Read a code unit inside and past the subject)
   *
   * ```ts
   * import { unitAt } from "./patterns.ts"
   *
   * void [unitAt("ab", 1), unitAt("ab", 2)]
   * ```
   */
  (subject: string, index: number): string
  /**
   * Data-last: fix the code-unit index first for use in a pipe.
   *
   * **Example** (Pipe a subject to read its first code unit)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { unitAt } from "./patterns.ts"
   *
   * void pipe("ab", unitAt(0))
   * ```
   */
  (index: number): (subject: string) => string
} = dual(2, (subject: string, index: number): string => subject[index] ?? "")

interface MatchCursor {
  readonly subject: string
  get pos(): number
  set pos(value: number)
}

/**
 * Match `pattern` anchored at `cursor.pos` in `cursor.subject`, advancing
 * the cursor past the match; `undefined`, with the cursor untouched, when it
 * does not match there.
 *
 * **Details**
 *
 * The cursor primitive both scanners advance with: a sticky clone run at the
 * cursor, so nothing slices the subject per attempt. A pattern that is
 * already sticky (built once with {@link stickyOf}) is used as is, so hot
 * callers that hoist their sticky twin to a module constant pay no
 * per-attempt `RegExp` construction.
 *
 * @category combinators
 */
export const matchFrom: {
  /**
   * Data-first: match `pattern` at `cursor.pos` and advance `cursor.pos` on success.
   *
   * **Example** (Advance past a match at the cursor)
   *
   * ```ts
   * import { matchFrom } from "./patterns.ts"
   *
   * const cursor = { subject: "a word", pos: 2 }
   * void [matchFrom(cursor, /^word/), cursor.pos]
   * ```
   */
  (cursor: MatchCursor, pattern: RegExp): string | undefined
  /**
   * Data-last: bind `pattern` first for use in a pipe.
   *
   * **Example** (Pipe a cursor through a sticky pattern match)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { matchFrom } from "./patterns.ts"
   *
   * const cursor = { subject: "a word", pos: 2 }
   * void [pipe(cursor, matchFrom(/^word/)), cursor.pos]
   * ```
   */
  (pattern: RegExp): (cursor: MatchCursor) => string | undefined
} = dual(2, (cursor: MatchCursor, pattern: RegExp): string | undefined => {
  const sticky = pattern.sticky ? pattern : stickyOf(pattern)
  sticky.lastIndex = cursor.pos
  const found = sticky.exec(cursor.subject)
  if (found === null) {
    return undefined
  }
  cursor.pos = sticky.lastIndex
  return found[0]
})
