/**
 * A review region reads its own reader atom so two regions can use different languages in the same registry.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import * as English from "@beep/locale/English"
import type { Formatters } from "@beep/locale/Formatters"
import type { WordsShape } from "@beep/locale/Words"

/**
 * The wording and formatters supplied to a single review region.
 *
 * @category models
 */
export interface RegionReader {
  readonly words: WordsShape
  readonly formatters: Formatters
}

/**
 * Provide each mounted review region with its own reader atom.
 *
 * @category constants
 */
export const ReaderScope = ScopedAtom.make((): Atom.Atom<RegionReader> =>
  Atom.make<RegionReader>({ words: English.words, formatters: English.formatters })
)
