/**
 * The messages a page can send to its socket owner. Credentials and origin never come from the page.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

const id = S.String.check(S.isPattern(/^[a-f0-9]{32}$/)).pipe(
  S.annotateKey({ description: "A socket identifier local to the sending document" })
)
const protocol = S.String.check(S.isPattern(/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/))

/**
 * An untrusted page message routed to the recorder
 *
 * **Details**
 *
 * A page asks to open a socket, send a text frame, report unsupported binary data or close the socket.
 *
 * @see {@link PageSocketRequest.Encoded} for the four messages accepted by the binding
 * @category models
 */
export const PageSocketRequest = S.TaggedUnion({
  Open: {
    id,
    url: S.NonEmptyString.pipe(S.annotateKey({ description: "The absolute WebSocket URL to judge" })),
    protocols: S.Array(protocol).pipe(S.annotateKey({ description: "Subprotocols in the order offered" }))
  },
  Text: { id, data: S.String.pipe(S.annotateKey({ description: "An untrusted text frame awaiting policy" })) },
  Binary: { id },
  Close: {
    id,
    code: S.Union([S.Literal(1000), S.Literal(1005), S.Int.check(S.isBetween({ minimum: 3000, maximum: 4999 }))]).pipe(
      S.annotateKey({ description: "A normal or application close code, or 1005 for an omitted code" })
    ),
    reason: S.String.pipe(S.annotateKey({ description: "The page's close reason" }))
  }
}).pipe($I.annotate("PageSocketRequest", { description: "An untrusted page message routed to the recorder" }))
export type PageSocketRequest = typeof PageSocketRequest.Type

export declare namespace PageSocketRequest {
  /**
   * The wire fields of each socket command.
   *
   * @see {@link PageSocketRequest} for the schema that checks the binding input
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Open"; readonly id: string; readonly url: string; readonly protocols: ReadonlyArray<string> }
    | { readonly _tag: "Text"; readonly id: string; readonly data: string }
    | { readonly _tag: "Binary"; readonly id: string }
    | { readonly _tag: "Close"; readonly id: string; readonly code: number; readonly reason: string }
}
