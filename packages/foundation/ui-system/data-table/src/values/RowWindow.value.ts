/**
 * Which lines of a long body are drawn, as data: what the window is worked out from (how far the body is scrolled,
 * how much of it shows, how many lines to draw beyond that on each side, the line kept drawn whatever the scroll) and
 * what it gives (the runs of lines drawn, each with the room left above it, and the room left below the last). The
 * lines' heights are a plain list beside it: fifteen thousand numbers are no schema's business.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const Index = S.Int.check(S.isGreaterThanOrEqualTo(0))
const Room = S.Finite.check(S.isGreaterThanOrEqualTo(0))

/**
 * One run of lines drawn and the room above it.
 *
 * **Details**
 *
 * One run of lines drawn, from `first` to `last` (both drawn), and the room in pixels between the run before it (or
 * the body's top) and its first line, which a spacer holds.
 *
 * @see {@link RowSegment.Encoded} for fields such as `first` and `last`
 * @category models
 */
export class RowSegment extends S.Opaque<RowSegment, { readonly brand: unique symbol }>()(
  S.Struct({
    first: Index.annotateKey({ description: "The run's first line." }),
    last: Index.annotateKey({ description: "The run's last line, drawn too." }),
    spacer: Room.annotateKey({ description: "The room above the run's first line, after the run before it." })
  }).pipe($I.annotate("RowSegment", { description: "One run of lines drawn and the room above it." }))
) {}

export declare namespace RowSegment {
  /**
   * Encoded form of {@link RowSegment}.
   *
   * @see {@link RowSegment} for the schema that checks fields such as `first` and `last`
   * @category models
   */
  export interface Encoded {
    readonly first: number
    readonly last: number
    readonly spacer: number
  }
}

/**
 * The runs of lines a long body draws, and the room below them.
 *
 * **Details**
 *
 * The lines a long body draws: its runs in order (the lines near the view, and the line kept drawn when it lies
 * apart), and the room below the last run. The runs' lines and the rooms add up to the body's whole height.
 *
 * @see {@link RowWindow.Encoded} for the `segments` and `tail` fields
 * @see {@link RowSegment} for the visible rows in each segment
 * @category models
 */
export class RowWindow extends S.Opaque<RowWindow, { readonly brand: unique symbol }>()(
  S.Struct({
    segments: S.Array(RowSegment),
    tail: Room.annotateKey({ description: "The room below the last run's last line." })
  }).pipe($I.annotate("RowWindow", { description: "The runs of lines a long body draws, and the room below them." }))
) {}

export declare namespace RowWindow {
  /**
   * Encoded form of {@link RowWindow}.
   *
   * @see {@link RowWindow} for the schema that checks the `segments` and `tail` fields
   * @category models
   */
  export interface Encoded {
    readonly segments: ReadonlyArray<RowSegment.Encoded>
    readonly tail: number
  }
}

/**
 * What a long body's window is worked out from.
 *
 * **Details**
 *
 * What a window is worked out from: how far into the body the view starts (`offset`), how tall the view is
 * (`viewport`), how many lines beyond it to draw on each side (`overscan`), and the line kept drawn wherever the
 * view is (`keep`, the line holding the grid's focus), none when no line is.
 *
 * @see {@link WindowInput.Encoded} for fields such as `offset` and `viewport`
 * @see {@link RowWindow} for the resulting view of the rows
 * @category models
 */
export class WindowInput extends S.Opaque<WindowInput, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite.annotateKey({ description: "How far into the body the view starts, in pixels." }),
    viewport: Room.annotateKey({ description: "How tall the view is, in pixels." }),
    overscan: Index.annotateKey({ description: "How many lines beyond the view are drawn on each side." }),
    keep: S.Option(Index).annotateKey({ description: "The line drawn wherever the view is: the focused one." })
  }).pipe($I.annotate("WindowInput", { description: "What a long body's window is worked out from." }))
) {}

export declare namespace WindowInput {
  /**
   * Encoded form of {@link WindowInput}.
   *
   * @see {@link WindowInput} for the schema that checks fields such as `offset` and `viewport`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly viewport: number
    readonly overscan: number
    readonly keep: O.Option<number>
  }
}

/**
 * The kind of a body's line: an item's row or a group's row.
 *
 * **Details**
 *
 * The kinds of line a body draws: an item's row and a group's row.
 *
 * @see {@link BodyLineKind.Encoded} for the input alternatives `"Item"` and `"Group"`
 * @category models
 */
export const BodyLineKind = LiteralKit(["Item", "Group"]).pipe(
  $I.annotate("BodyLineKind", { description: "The kind of a body's line: an item's row or a group's row." })
)

export type BodyLineKind = typeof BodyLineKind.Type

export declare namespace BodyLineKind {
  /**
   * Encoded form of {@link BodyLineKind}.
   *
   * @see {@link BodyLineKind} for the schema that distinguishes the cases `"Item"` and `"Group"`
   * @category models
   */
  export type Encoded = "Item" | "Group"
}

/**
 * How tall an item's row and a group's row are drawn.
 *
 * **Details**
 *
 * How tall a line of each kind is drawn, in pixels, as measured on screen: an item's row and a group's row. Each is
 * the distance from a row's top to the next row's, so the line between rows is counted once.
 *
 * @see {@link LinePitch.Encoded} for the `item` and `group` fields
 * @see {@link BodyLineKind} for the kinds of line whose height is measured
 * @category models
 */
export class LinePitch extends S.Opaque<LinePitch, { readonly brand: unique symbol }>()(
  S.Struct({
    item: S.Finite.check(S.isGreaterThan(0)).annotateKey({ description: "An item's row, in pixels." }),
    group: S.Finite.check(S.isGreaterThan(0)).annotateKey({ description: "A group's row, in pixels." })
  }).pipe($I.annotate("LinePitch", { description: "How tall an item's row and a group's row are drawn." }))
) {}

export declare namespace LinePitch {
  /**
   * Encoded form of {@link LinePitch}.
   *
   * @see {@link LinePitch} for the schema that checks the `item` and `group` fields
   * @category models
   */
  export interface Encoded {
    readonly item: number
    readonly group: number
  }
}

/**
 * The span of the body the view shows, in whole steps.
 *
 * **Details**
 *
 * How much of the body the view shows, rounded out to whole steps so the window is worked out again only when the
 * view moved a step: `offset` rounded down, `viewport` rounded up and a step longer, so the rounded span always
 * holds the view.
 *
 * @see {@link ScrollBand.Encoded} for the `offset` and `viewport` fields
 * @see {@link WindowInput} for the other inputs used to compute the window
 * @see {@link RowWindow} for the portion of the grid shown at this position
 * @category models
 */
export class ScrollBand extends S.Opaque<ScrollBand, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: Room.annotateKey({ description: "Where the view starts, rounded down to a step." }),
    viewport: Room.annotateKey({ description: "How tall the view is, rounded up to a step, and one step more." })
  }).pipe($I.annotate("ScrollBand", { description: "The span of the body the view shows, in whole steps." }))
) {}

export declare namespace ScrollBand {
  /**
   * Encoded form of {@link ScrollBand}.
   *
   * @see {@link ScrollBand} for the schema that checks the `offset` and `viewport` fields
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly viewport: number
  }
}
