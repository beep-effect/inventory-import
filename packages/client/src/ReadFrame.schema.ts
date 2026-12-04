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

/** The cases of a read frame and their encoded forms. */
export declare namespace ReadFrame {
  export type Entry = Extract<ReadFrame, { readonly _tag: "Entry" }>
  export namespace Entry {
    export interface Encoded {
      readonly _tag: "Entry"
      readonly commandId: string
      readonly seq: number
    }
  }
  export type CaughtUp = Extract<ReadFrame, { readonly _tag: "CaughtUp" }>
  export namespace CaughtUp {
    export interface Encoded {
      readonly _tag: "CaughtUp"
    }
  }
  export type Encoded = Entry.Encoded | CaughtUp.Encoded
}

/** What the client needs from the library's event stream. */
export type Frame =
  | { readonly envelope: { readonly commandId: string; readonly seq: number } }
  | { readonly _tag: "CaughtUp" }

/** Projects the library's event into the fields used by the prediction fold. */
export const readFrameOf = (frame: Frame): ReadFrame =>
  "envelope" in frame ? ReadFrame.cases.Entry.make(frame.envelope) : ReadFrame.cases.CaughtUp.make({})
