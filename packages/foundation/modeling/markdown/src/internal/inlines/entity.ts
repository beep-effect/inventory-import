/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * `parseEntity`: a character reference in any of the three spec forms decodes
 * to the character it names. A reference this engine cannot resolve is left
 * as the literal source text, which is upstream's behavior too — its
 * `decodeHTMLStrict` returns the input unchanged for an unknown name.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { decodeEntity } from "../entities.ts"
import type { InlineConstruct } from "../inlineTypes.ts"
import { stickyOf } from "../patterns.ts"
import { ENTITY } from "../unescape.ts"

const C_AMPERSAND = "&"

const reEntityHere = stickyOf(new RegExp(`^${ENTITY}`, "i"))

/**
 * Decodes a named, decimal or hexadecimal character reference.
 *
 * **Example** (Register the character reference trigger)
 *
 * ```ts
 * import { entityConstruct } from "./entity.ts"
 *
 * void (entityConstruct.triggers)
 * ```
 *
 * @category converting
 */
export const entityConstruct: InlineConstruct = {
  name: "entity",
  triggers: [C_AMPERSAND],
  parse: (scanner) => {
    const from = scanner.pos
    const matched = scanner.match(reEntityHere)
    if (matched === undefined) {
      return false
    }
    scanner.appendText(
      O.getOrElse(decodeEntity(matched), () => matched),
      from,
      scanner.pos
    )
    return true
  }
}
