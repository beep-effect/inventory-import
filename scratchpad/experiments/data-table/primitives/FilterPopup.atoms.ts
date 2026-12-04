/**
 * The atoms of the toolbar's popups: each filter popup's draft, made when its content is drawn (so every opening starts
 * from the chip or from nothing), and whether a heading's filter popup is open.
 *
 * @packageDocumentation
 */
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { Draft, FilterPopupInput } from "./FilterDraft.rules.ts"
import { draftStart } from "./FilterDraft.rules.ts"

/** One open filter popup's draft, started from the column and the chip it edits. */
export const FilterPopupScope = ScopedAtom.make((input: FilterPopupInput) => Atom.make<Draft>(draftStart(input)))

/**
 * Whether one heading's filter popup is open: its menu's "Filter…" asks for it ("Opening") and the popup opens under
 * the heading once the menu has closed.
 */
export const HeadingFilterScope = ScopedAtom.make(() => Atom.make<"Closed" | "Opening" | "Open">("Closed"))
