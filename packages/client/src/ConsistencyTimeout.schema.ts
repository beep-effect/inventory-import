/**
 * The shape the client uses to recognize a model view that timed out. The one thing a reader must not break:
 * a command can have stored its events even though the view has yet to catch up.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A read or a command that waited longer than its timeout for a view to catch up
 *
 * **Details**
 *
 * Matches the model library's `ConsistencyTimeout` field for field so `sayError` can recognize it across
 * package boundaries. On a command timeout, the events are already stored in `stream` at `version`.
 * The view still needs to catch up.
 *
 * @see {@link ConsistencyTimeout.Encoded} for fields such as `_tag` and `view`
 * @category models
 */
export class ConsistencyTimeout extends S.Opaque<ConsistencyTimeout, { readonly brand: unique symbol }>()(
  S.TaggedStruct("ConsistencyTimeout", {
    view: S.String.annotateKey({ description: "The view, stream or projection that had not caught up" }),
    key: S.String.annotateKey({ description: "The key of the view that was read or waited for" }),
    stream: S.String.annotateKey({ description: "The stream whose write the view had not handled yet" }),
    version: S.Finite.annotateKey({ description: "The stream's version the view had to reach" })
  }).pipe(
    $I.annotate("ConsistencyTimeout", {
      description: "A read or a command that waited longer than its timeout for a view to catch up"
    })
  )
) {
  static readonly is = S.is(this)
}
export declare namespace ConsistencyTimeout {
  /**
   * `ConsistencyTimeout` on the wire, as the library's class encodes it.
   *
   * @see {@link ConsistencyTimeout} for the schema that checks fields such as `_tag` and `view`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConsistencyTimeout"
    readonly view: string
    readonly key: string
    readonly stream: string
    readonly version: number
  }
}
