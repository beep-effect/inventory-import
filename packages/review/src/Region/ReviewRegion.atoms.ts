/**
 * One region's atoms: the atom that holds a region, made once where the region is first drawn, and what a caller
 * that says nothing is taken to say, each an atom as the caller's own would be. The region's runtime
 * (`ReviewRegion.runtime.ts`) works the region out. The atom moved from the root's `ReviewRegion.atoms.ts`; the
 * defaults from `ReviewRegion.component.tsx`.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { ReviewHistory } from "../Draft/values/ReviewHistory.value.ts"
import type { RegionInput } from "./ReviewRegion.runtime.ts"
import { makeRegion } from "./ReviewRegion.runtime.ts"
import type { RuleFixMode } from "./values/RuleFixMode.value.ts"
import { ruleFixModes } from "./values/RuleFixMode.value.ts"

/** One region's atoms as an atom: made in the registry that first reads it, with that registry to act through. */
export const region = (input: RegionInput) => Atom.readable((get) => makeRegion(input, get.registry))

/**
 * One region's atoms, made when the region is first drawn and let go with it: its parts (the table, the phone's
 * queue) read the same atoms from here, not from props handed down.
 */
export const RegionScope = ScopedAtom.make(region)

/** No keys while the region is only looking. */
export const noKeys: Atom.Atom<void> = Atom.readable(() => undefined)
/** No history of the caller's own: nothing to undo or redo. */
export const noHistory = Atom.make(ReviewHistory.make({ undo: [], redo: [] }))

// What a caller that says nothing is taken to say, each an atom as the caller's own would be.
/** No rule to check a typed value with. */
export const noRecheck: RegionInput["recheck"] = Atom.make(O.none())
/** No answer of the caller's own on a row. */
export const noRowAction: RegionInput["rowAction"] = Atom.make(O.none())
/** The person may decide. */
export const deciding: RegionInput["readOnly"] = Atom.make(false)
/** Nobody takes the acts: a caller that keeps the decisions itself needs only the state. */
export const noActs: RegionInput["keepAct"] = Atom.writable(
  () => undefined,
  () => undefined
)
/** The rules' fixes are proposals. */
export const proposes: RegionInput["ruleFixes"] = Atom.make<RuleFixMode>(ruleFixModes.Propose)
/** No words of the caller's own: the region says its defaults. */
export const noWordsGiven: RegionInput["words"] = Atom.make({})
