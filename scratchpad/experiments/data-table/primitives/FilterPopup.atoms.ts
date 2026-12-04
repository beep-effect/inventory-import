/**
 * The atoms of the toolbar's popups: each filter popup's draft, made when its content is drawn (so every opening starts
 * from the chip or from nothing), and whether a heading's filter popup is open.
 *
 * @packageDocumentation
 */
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

import type { Draft, FilterPopupInput } from "./FilterDraft.rules.ts"
import { draftStart } from "./FilterDraft.rules.ts"

/** One open filter popup's draft, started from the column and the chip it edits. */
export const FilterPopupScope = ScopedAtom.make((input: FilterPopupInput) => Atom.make<Draft>(draftStart(input)))

/**
 * Where a heading's filter popup stands: closed, asked for by the menu's "Filter…" ("Opening": the popup opens under
 * the heading once the menu has closed), or open.
 *
 * @category models
 */
export const PopupState = LiteralKit(["Closed", "Opening", "Open"]).pipe(
  $I.annotate("PopupState", { description: "Where a table heading's filter popup stands." })
)

/**
 * Runtime type of {@link PopupState}.
 *
 * @category models
 */
export type PopupState = typeof PopupState.Type

/** Whether one heading's filter popup is open, asked for, or closed. */
export const HeadingFilterScope = ScopedAtom.make(() => Atom.make<PopupState>("Closed"))
