/**
 * The table's row height, kept in this browser. Its own file, with no screen in it, so the rule is tested without one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { keptRuntime } from "../Kept/Kept.runtime.ts"
import { Density } from "./values/Density.value.ts"

// literal-case: the words a browser stored before the density's words were PascalCase, still read as the words they are now
const EarlierDensity = S.Literals(["compact", "comfortable"]).transform(["Compact", "Comfortable"])

/** A kept row height in its word, or in the word stored before, read as the word it is now and written in it. */
const KeptDensity = S.Union([Density, EarlierDensity])

/**
 * Compact (36 px rows) or comfortable (44 px), remembered in this browser: a preference, not progress. The atom is
 * the browser's own record of it (`Atom.kvs`): read from storage when first read, written there with every choice,
 * and held for the visit where the browser keeps nothing.
 *
 * @category constants
 */
export const density = Atom.kvs({
  runtime: keptRuntime,
  key: "review-density",
  schema: KeptDensity,
  defaultValue: (): Density => Density.Enum.Compact
})
