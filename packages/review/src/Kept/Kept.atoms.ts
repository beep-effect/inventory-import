/**
 * A value this browser keeps between visits, as an atom: for a screen's own small records beside the saved progress.
 *
 * @packageDocumentation
 */

import type * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { keptRuntime } from "./Kept.runtime.ts"

/**
 * One value kept in this browser under `key`, as its own record: read from storage when first read, written there
 * with every write, held for the visit where the browser keeps nothing. A value that is none is no entry at all.
 *
 * **When to use**
 *
 * For saved progress that starts empty, use the scope’s progress key, an option codec and a default of None.
 *
 * @category constructors
 */
export const kept = <Kept extends S.ConstraintCodec<unknown, unknown>>(options: {
  readonly key: string
  readonly schema: Kept
  readonly defaultValue: () => Kept["Type"]
}): Atom.Writable<Kept["Type"], Kept["Type"]> => Atom.kvs({ runtime: keptRuntime, ...options })
