/**
 * Moving through the table's cells as data: the lines a key moves over (the heading row, a group's row, an item's row,
 * the totals row), a cell named by its line and its column, the one cell that holds the grid's tab stop, the keys the
 * grid takes and what a key does. A cell is named by identity, never by its place, so the cell a person is on survives
 * a sort, a filter and a moved column; the places it had are kept beside it for when it goes.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * One line of the grid: the headings, a group, an item or the totals.
 *
 * **Details**
 *
 * One line of the grid, in the order a person moves over them: the heading row first, then each group's row and each
 * item's row as the body draws them, then the totals row. The coverage line under the headings is no line: it holds
 * nothing to act on, and the keys pass over it.
 *
 * - `Group`: a group's row, by its key; whether it is open.
 * - `Item`: an item's row, by its key.
 *
 * @see {@link GridLine.Encoded} for the cases tagged `Heading` and `Group` among others
 * @category models
 */
export const GridLine = S.TaggedUnion({
  Heading: {},
  Group: {
    key: S.String.annotateKey({ description: "The group's line key." }),
    open: S.Boolean.annotateKey({ description: "The group's rows are drawn under it." })
  },
  Item: { key: S.String.annotateKey({ description: "The item's line key." }) },
  Totals: {}
}).pipe($I.annotate("GridLine", { description: "One line of the grid: the headings, a group, an item or the totals." }))

export type GridLine = typeof GridLine.Type

export declare namespace GridLine {
  /**
   * Encoded form of {@link GridLine}.
   *
   * @see {@link GridLine} for the schema that checks the cases tagged `Heading` and `Group` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Heading" }
    | { readonly _tag: "Group"; readonly key: string; readonly open: boolean }
    | { readonly _tag: "Item"; readonly key: string }
    | { readonly _tag: "Totals" }
}

/**
 * One cell of the grid, by its line and its column.
 *
 * **Details**
 *
 * One cell of the grid, named by its line's key and its column's id.
 *
 * @see {@link GridCell.Encoded} for the `line` and `column` fields
 * @category models
 */
export class GridCell extends S.Opaque<GridCell, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.String.annotateKey({ description: "The line's key: `heading`, `totals`, `item:<key>` or `group:<path>`." }),
    column: S.String.annotateKey({ description: "The column's id." })
  }).pipe($I.annotate("GridCell", { description: "One cell of the grid, by its line and its column." }))
) {}

export declare namespace GridCell {
  /**
   * Encoded form of {@link GridCell}.
   *
   * @see {@link GridCell} for the schema that checks the `line` and `column` fields
   * @category models
   */
  export interface Encoded {
    readonly line: string
    readonly column: string
  }
}

const Place = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * The cell that holds the grid's tab stop, and where it stood.
 *
 * **Details**
 *
 * The cell that holds the grid's tab stop, and the places its line and its column had when it took it: where the
 * stop goes when that line or that column is no longer drawn.
 *
 * @see {@link GridFocus.Encoded} for fields such as `cell` and `line`
 * @see {@link GridCell} for the cell that holds focus
 * @category models
 */
export class GridFocus extends S.Opaque<GridFocus, { readonly brand: unique symbol }>()(
  S.Struct({
    cell: GridCell,
    line: Place.annotateKey({ description: "The line's place among the grid's lines when the cell took the stop." }),
    column: Place.annotateKey({
      description: "The column's place among the shown columns when the cell took the stop."
    })
  }).pipe($I.annotate("GridFocus", { description: "The cell that holds the grid's tab stop, and where it stood." }))
) {}

export declare namespace GridFocus {
  /**
   * Encoded form of {@link GridFocus}.
   *
   * @see {@link GridFocus} for the schema that checks fields such as `cell` and `line`
   * @category models
   */
  export interface Encoded {
    readonly cell: GridCell.Encoded
    readonly line: number
    readonly column: number
  }
}

/**
 * The grid's lines and columns in order, and a screen's lines.
 *
 * **Details**
 *
 * The grid as the keys move over it: its lines in order, its shown columns in order, and how many lines a screen
 * holds (what Page Up and Page Down move by).
 *
 * @see {@link GridOutline.Encoded} for fields such as `lines` and `columns`
 * @see {@link GridLine} for the contents of one line in the grid
 * @category models
 */
export class GridOutline extends S.Opaque<GridOutline, { readonly brand: unique symbol }>()(
  S.Struct({
    lines: S.NonEmptyArray(GridLine),
    columns: S.NonEmptyArray(S.String),
    page: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({ description: "The lines one screen holds." })
  }).pipe($I.annotate("GridOutline", { description: "The grid's lines and columns in order, and a screen's lines." }))
) {}

export declare namespace GridOutline {
  /**
   * Encoded form of {@link GridOutline}.
   *
   * @see {@link GridOutline} for the schema that checks fields such as `lines` and `columns`
   * @category models
   */
  export interface Encoded {
    readonly lines: readonly [GridLine.Encoded, ...ReadonlyArray<GridLine.Encoded>]
    readonly columns: readonly [string, ...ReadonlyArray<string>]
    readonly page: number
  }
}

/**
 * A key the grid reads.
 *
 * **Details**
 *
 * A key the grid reads: the arrows, Home and End, Ctrl+Home and Ctrl+End (`GridHome`, `GridEnd`), Page Up and Page
 * Down, Enter, Space and Escape.
 *
 * @see {@link GridKey.Encoded} for the input alternatives including `"Up"` and `"Down"`
 * @category models
 */
export const GridKey = LiteralKit([
  "Up",
  "Down",
  "Left",
  "Right",
  "Home",
  "End",
  "GridHome",
  "GridEnd",
  "PageUp",
  "PageDown",
  "Enter",
  "Space",
  "Escape"
]).pipe($I.annotate("GridKey", { description: "A key the grid reads." }))

export type GridKey = typeof GridKey.Type

export declare namespace GridKey {
  /**
   * Encoded form of {@link GridKey}.
   *
   * @see {@link GridKey} for the schema that distinguishes the cases including `"Up"` and `"Down"`
   * @category models
   */
  export type Encoded =
    | "Up"
    | "Down"
    | "Left"
    | "Right"
    | "Home"
    | "End"
    | "GridHome"
    | "GridEnd"
    | "PageUp"
    | "PageDown"
    | "Enter"
    | "Space"
    | "Escape"
}

/**
 * Where in the grid a key was pressed.
 *
 * **Details**
 *
 * Where a key was pressed: the cell holding focus, whether focus is on a control of that cell (a heading's or a
 * total's menu, a group's button) and whether it is on a heading's resize handle.
 *
 * @see {@link GridAt.Encoded} for fields such as `focus` and `control`
 * @see {@link GridFocus} for the cell holding the tab stop and its position
 * @category models
 */
export class GridAt extends S.Opaque<GridAt, { readonly brand: unique symbol }>()(
  S.Struct({
    focus: GridFocus,
    control: S.Boolean.annotateKey({ description: "Focus is on the cell's control, which acts on Enter and Space." }),
    handle: S.Boolean.annotateKey({ description: "Focus is on the heading's resize handle, whose own keys size it." })
  }).pipe($I.annotate("GridAt", { description: "Where in the grid a key was pressed." }))
) {}

export declare namespace GridAt {
  /**
   * Encoded form of {@link GridAt}.
   *
   * @see {@link GridAt} for the schema that checks fields such as `focus` and `control`
   * @category models
   */
  export interface Encoded {
    readonly focus: GridFocus.Encoded
    readonly control: boolean
    readonly handle: boolean
  }
}

/**
 * What a key does in the grid.
 *
 * **Details**
 *
 * - `Focus`: focus moves to the cell.
 * - `Open`, `Close`: the group's row opens or closes, focus staying on it.
 * - `Stay`: nothing moves, and the key is kept from the browser and the control (an arrow at the grid's edge never
 *   scrolls the region under a cell that did not move, nor opens a menu).
 * - `Pass`: the key is left to the control or the browser (Enter or Space on a menu or a group's button, Escape, the
 *   handle's own keys).
 *
 * @see {@link GridIntent.Encoded} for the cases tagged `Focus` and `Open` among others
 * @see {@link GridCell} for the cell targeted by a focus request
 * @category models
 */
export const GridIntent = S.TaggedUnion({
  Focus: { cell: GridCell },
  Open: { line: S.String.annotateKey({ description: "The group's line key." }) },
  Close: { line: S.String.annotateKey({ description: "The group's line key." }) },
  Stay: {},
  Pass: {}
}).pipe($I.annotate("GridIntent", { description: "What a key does in the grid." }))

export type GridIntent = typeof GridIntent.Type

export declare namespace GridIntent {
  /**
   * Encoded form of {@link GridIntent}.
   *
   * @see {@link GridIntent} for the schema that checks the cases tagged `Focus` and `Open` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Focus"; readonly cell: GridCell.Encoded }
    | { readonly _tag: "Open"; readonly line: string }
    | { readonly _tag: "Close"; readonly line: string }
    | { readonly _tag: "Stay" }
    | { readonly _tag: "Pass" }
}

/**
 * A box on screen, in pixels from the window's top left.
 *
 * **Details**
 *
 * A box on screen, in pixels from the window's top left: a cell, or the part of the scrolling region that shows rows
 * (inside its border, under the held heading, above the held totals, between the held columns).
 *
 * @see {@link GridBox.Encoded} for fields such as `top` and `bottom`
 * @category models
 */
export class GridBox extends S.Opaque<GridBox, { readonly brand: unique symbol }>()(
  S.Struct({
    top: S.Finite,
    bottom: S.Finite,
    left: S.Finite,
    right: S.Finite
  }).pipe($I.annotate("GridBox", { description: "A box on screen, in pixels from the window's top left." }))
) {}

export declare namespace GridBox {
  /**
   * Encoded form of {@link GridBox}.
   *
   * @see {@link GridBox} for the schema that checks fields such as `top` and `bottom`
   * @category models
   */
  export interface Encoded {
    readonly top: number
    readonly bottom: number
    readonly left: number
    readonly right: number
  }
}

/**
 * Which cell holds the grid's tab stop, and whether focus is in it.
 *
 * **Details**
 *
 * One table's grid as a person holds it: the cell with the tab stop (none before the table first drew), whether
 * focus is in the grid or in a menu opened from it, so that a cell that goes while focus is on it hands focus on
 * rather than to the page, and a cell a key moved to that is not drawn yet, which focus goes to once it is.
 *
 * @see {@link GridState.Encoded} for fields such as `stop` and `holding`
 * @category models
 */
export class GridState extends S.Opaque<GridState, { readonly brand: unique symbol }>()(
  S.Struct({
    stop: S.Option(GridFocus),
    holding: S.Boolean.annotateKey({ description: "Focus is in the grid, or in a menu opened from one of its cells." }),
    pending: S.Option(
      S.Struct({
        cell: GridCell,
        until: S.Finite.annotateKey({ description: "The time (ms, the page's clock) after which it is given up." })
      })
    ).annotateKey({
      description:
        "A cell a key moved focus to that was not drawn yet (a long body draws its line on the next draw): focused once it is drawn."
    })
  }).pipe(
    $I.annotate("GridState", { description: "Which cell holds the grid's tab stop, and whether focus is in it." })
  )
) {}

export declare namespace GridState {
  /**
   * Encoded form of {@link GridState}.
   *
   * @see {@link GridState} for the schema that checks fields such as `stop` and `holding`
   * @category models
   */
  export interface Encoded {
    readonly stop: O.Option<GridFocus.Encoded>
    readonly holding: boolean
    readonly pending: O.Option<{ readonly cell: GridCell.Encoded; readonly until: number }>
  }
}
