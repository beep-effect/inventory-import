/**
 * Ported from cmark-gfm@0.29.0.gfm.13 (https://github.com/github/cmark-gfm)
 *
 * **Details**
 *
 * Copyright (c) 2014, John MacFarlane; Copyright (c) 2015, GitHub, Inc.
 * License: BSD-2-Clause
 *
 * `strikethrough`: GFM strikethrough, as a delimiter-stack
 * construct. Both halves live here — `match`, which measures a `~` run and
 * pushes it, and `insert`, which pairs two runs into a `delete` node — because
 * the parser's `processEmphasis` calls the second one the way upstream's
 * `process_emphasis` calls `insert_inline_from_delim`.
 *
 * Three rules carry the whole construct:
 *
 * 1. Only runs of ONE or TWO tildes are pushed. Upstream's `match` gates the
 * push on `delims == 2 || delims == 1`, so `~~~foo~~~` has no delimiters at
 * all and stays literal — it is not a long run failing to pair, it never
 * became a candidate.
 * 2. Flanking is emphasis's flanking. Upstream calls the same
 * `scan_delimiters` and uses its two flags directly, which is `*`'s rule,
 * not `_`'s: intraword strikethrough is allowed.
 * 3. The two runs must be the SAME LENGTH. Upstream's `insert` compares the
 * two text literals' lengths and bails when they differ — but bails through
 * `done:`, which still drops every delimiter in between, so a mismatched
 * pair is spent rather than retried.
 *
 * Registered under the `gfm` dialect only.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { InlineNode } from "../inlineNode.ts"
import { insertAfter, makeInlineNode, moveSiblings, unlink } from "../inlineNode.ts"
import type { Delimiter, InlineScanner } from "../inlineTypes.ts"
import { InlineConstruct } from "../inlineTypes.ts"
import { pushDelimiterRun, scanDelims } from "./emphasis.ts"

/**
 * The `~` character — the construct's only trigger.
 *
 * **Example** (Inspect the tilde trigger)
 *
 * ```ts
 * import { C_TILDE } from "./strikethrough.ts"
 *
 * void (C_TILDE)
 * ```
 *
 * @category constants
 */
export const C_TILDE = "~"

/**
 * Consume a `~` run as literal text and, when it is a viable one- or
 * two-tilde run, push it onto the shared delimiter stack.
 *
 * **Details**
 *
 * The run becomes a text node either way: a `~` that never pairs has to
 * survive as the character it is.
 */
const handleTilde = (scanner: InlineScanner): boolean => {
  const res = scanDelims(scanner, C_TILDE)
  if (O.isNone(res)) {
    return false
  }

  const run = res.value
  pushDelimiterRun(scanner, C_TILDE, run, (run.canOpen || run.canClose) && run.numdelims <= 2)
  return true
}

/**
 * Pair `opener` with `closer` into a `delete` node — upstream's `insert`.
 *
 * **Details**
 *
 * Returns the delimiter the caller's loop continues from, which upstream
 * captures as `closer->next` BEFORE it starts unlinking, so both the matched
 * and the mismatched path resume at the same place.
 *
 * **Gotchas**
 *
 * Only equal-length runs form a `delete` node. Both matched and mismatched
 * pairs remove the delimiters from the closer back through the opener.
 *
 * @category converting
 */
export const insertStrikethrough: {
  /**
   * Data-first: pair `opener` and `closer` directly on `scanner`.
   *
   * **Example** (Insert a strikethrough node directly)
   *
   * ```ts
   * import { makeInlineNode } from "../inlineNode.ts"
   * import type { InlineScanner } from "../inlineTypes.ts"
   * import { Delimiter } from "../inlineTypes.ts"
   * import { C_TILDE, insertStrikethrough } from "./strikethrough.ts"
   *
   * const opener = new Delimiter(C_TILDE, makeInlineNode("text", 0, 2, "~~"), 2, true, false, undefined)
   * const closer = new Delimiter(C_TILDE, makeInlineNode("text", 6, 8, "~~"), 2, false, true, opener)
   * const insert = (scanner: InlineScanner) => insertStrikethrough(scanner, opener, closer)
   * void insert
   * ```
   */
  (scanner: InlineScanner, opener: Delimiter, closer: Delimiter): Delimiter | undefined
  /**
   * Data-last: bind `opener` and `closer` for a pipe over a scanner.
   *
   * **Example** (Pipe a scanner into insertStrikethrough)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { makeInlineNode } from "../inlineNode.ts"
   * import type { InlineScanner } from "../inlineTypes.ts"
   * import { Delimiter } from "../inlineTypes.ts"
   * import { C_TILDE, insertStrikethrough } from "./strikethrough.ts"
   *
   * const opener = new Delimiter(C_TILDE, makeInlineNode("text", 0, 2, "~~"), 2, true, false, undefined)
   * const closer = new Delimiter(C_TILDE, makeInlineNode("text", 6, 8, "~~"), 2, false, true, opener)
   * const insert = (scanner: InlineScanner) => pipe(scanner, insertStrikethrough(opener, closer))
   * void insert
   * ```
   */
  (opener: Delimiter, closer: Delimiter): (scanner: InlineScanner) => Delimiter | undefined
} = dual(3, (scanner: InlineScanner, opener: Delimiter, closer: Delimiter): Delimiter | undefined => {
  const resume = closer.next
  const openerNode = opener.node
  const closerNode = closer.node

  if (openerNode.value.length === closerNode.value.length) {
    // Every tilde on both sides is spent, unlike emphasis, which may leave
    // a run partially unused.
    const delims = openerNode.value.length
    openerNode.value = ""
    openerNode.end -= delims
    closerNode.value = ""
    closerNode.start += delims

    const strikethrough: InlineNode = makeInlineNode("delete", openerNode.end, closerNode.start)
    moveSiblings(strikethrough, openerNode.next, closerNode)
    insertAfter(openerNode, strikethrough)
    unlink(openerNode)
    unlink(closerNode)
  }

  // Upstream's `done:` label: matched or not, every delimiter from the
  // closer back through the opener is removed.
  let delimiter: Delimiter | undefined = closer
  while (delimiter !== undefined && delimiter !== opener) {
    const previous: Delimiter | undefined = delimiter.previous
    scanner.removeDelimiter(delimiter)
    delimiter = previous
  }
  scanner.removeDelimiter(opener)

  return resume
})

/**
 * Recognizes GFM strikethrough: `~foo~` and `~~foo~~`.
 *
 * **Example** (Inspect the GFM strikethrough trigger)
 *
 * ```ts
 * import { strikethroughConstruct } from "./strikethrough.ts"
 *
 * void (strikethroughConstruct.triggers[0])
 * ```
 *
 * @category converting
 */
export const strikethroughConstruct = new InlineConstruct("strikethrough", [C_TILDE], handleTilde)
