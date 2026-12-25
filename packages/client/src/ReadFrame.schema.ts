/**
 * Frames consumed by the client's prediction fold.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The entries and caught-up marker read from a model's event stream.
 *
 * @see {@link ReadFrame.Encoded} for the input alternatives `Entry.Encoded` and `CaughtUp.Encoded`
 * @category models
 */
export const ReadFrame = S.TaggedUnion({
  Entry: {
    commandId: S.String.annotateKey({ description: "The command that produced this event" }),
    seq: S.Finite.annotateKey({ description: "The event position the watched snapshot cursor must reach" })
  },
  CaughtUp: {}
}).pipe(
  $I.annotate("ReadFrame", {
    description: "The entries and caught-up marker read from a model's event stream."
  })
)

export type ReadFrame = typeof ReadFrame.Type

export declare namespace ReadFrame {
  /**
   * Narrows `ReadFrame` to records whose `_tag` is `"Entry"`.
   *
   * @category models
   */
  export type Entry = Extract<ReadFrame, { readonly _tag: "Entry" }>
  /**
   * The wire representation of the `Entry` case of `ReadFrame` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Entry {
    /**
     * The `Entry` case of `ReadFrame` in its serialized form, with `commandId`, `seq`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Entry"
      readonly commandId: string
      readonly seq: number
    }
  }
  /**
   * Narrows `ReadFrame` to records whose `_tag` is `"CaughtUp"`.
   *
   * @category models
   */
  export type CaughtUp = Extract<ReadFrame, { readonly _tag: "CaughtUp" }>
  /**
   * The wire representation of the `CaughtUp` case of `ReadFrame` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CaughtUp {
    /**
     * The `CaughtUp` case of `ReadFrame` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CaughtUp"
    }
  }
  /**
   * The encoded form accepted by the `ReadFrame` schema.
   *
   * @see {@link ReadFrame} for the schema that distinguishes the cases `Entry.Encoded` and `CaughtUp.Encoded`
   * @category models
   */
  export type Encoded = Entry.Encoded | CaughtUp.Encoded
}

/**
 * What the client needs from the library's event stream.
 *
 * @category models
 */
export type Frame =
  | { readonly envelope: { readonly commandId: string; readonly seq: number } }
  | { readonly _tag: "CaughtUp" }

/**
 * Projects the library's event into the fields used by the prediction fold.
 *
 * @category converting
 */
export const readFrameOf = (frame: Frame): ReadFrame =>
  "envelope" in frame ? ReadFrame.cases.Entry.make(frame.envelope) : ReadFrame.cases.CaughtUp.make({})

/**
 * A frame of a followed log, as far as the kit reads it: an entry with its place, or the marker that the history has
 * been sent, with the place of the history's last entry.
 *
 * @category models
 */
export type PlacedFrame =
  | { readonly envelope: { readonly seq: number } }
  | { readonly _tag: "CaughtUp"; readonly cursor: number }

/**
 * Reads the place a followed log is at once it has taken `frame`: a read opened after it is sent nothing twice.
 *
 * @category getters
 */
export const placeOf = (frame: PlacedFrame): number => ("envelope" in frame ? frame.envelope.seq : frame.cursor)
