/**
 * The six editable rows shared by the grid and its stored-value echo.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Atom from "effect/reactivity/Atom"

import { GridRow } from "./values/GridRow.value.ts"

const row = (id: string): GridRow =>
  GridRow.make({
    id,
    text: "ab",
    number: 12,
    url: "https://a.example",
    long: "ab",
    textShown: "ab",
    numberShown: 12,
    urlShown: "https://a.example",
    longShown: "ab"
  })

/**
 * The grid’s editable rows in their original order.
 *
 * @category properties
 */
export const rows = Atom.make<ReadonlyArray<GridRow>>(A.map(["r1", "r2", "r3", "r4", "r5", "r6"], row))
