/**
 * The layout the room the page has selects: a table when it has 1101px, a shorter table on a tablet, one decision at a time on a phone. A leaf every part of the region reads.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { contentBelowOf } from "@inventory/ui/ContentWidth.atoms"
import { narrowBelow } from "@inventory/ui/ContentWidth.data"

import { Layout } from "./values/Layout.value.ts"

// Widths of the page's own area (the window less the sidebar), from `@inventory/ui/ContentWidth.data`.
const narrowUnder = narrowBelow
const mediumUnder = 1101

/**
 * The layout for the room the page has. Worked out from the window and the sidebar's width, never from an element,
 * so nothing measures layout. Every part of the region reads it here.
 *
 * @category constants
 */
export const regionLayout: Atom.Atom<Layout> = Atom.readable((get) =>
  get(contentBelowOf(narrowUnder))
    ? Layout.Enum.Narrow
    : get(contentBelowOf(mediumUnder))
      ? Layout.Enum.Medium
      : Layout.Enum.Wide
)
