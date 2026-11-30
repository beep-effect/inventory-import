/**
 * Frames consumed by the client's prediction fold.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

const ReadFrame = S.TaggedUnion({
  Entry: { commandId: S.String, seq: S.Finite },
  CaughtUp: {}
}).annotate({
  identifier: "@inventory/client/Model/ReadFrame",
  description: "The entries and caught-up marker read from a model's event stream."
})

/** What the client needs from the library's event stream. */
export type Frame =
  | { readonly envelope: { readonly commandId: string; readonly seq: number } }
  | { readonly _tag: "CaughtUp" }

/** The client's frame schema and the projection from the library's event format. */
export const readFrames = {
  schema: ReadFrame,
  fromEvent: (frame: Frame) =>
    "envelope" in frame ? ReadFrame.cases.Entry.make(frame.envelope) : ReadFrame.cases.CaughtUp.make({})
}
