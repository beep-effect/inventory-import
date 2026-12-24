/**
 * The shape the client reads a model command's receipt by: what it committed, so a read after it can wait for it. The
 * one thing a reader must not break: a commit is the library's `AtLeast` field for field, or a read sent with it is
 * refused as a payload the server cannot decode.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A write a read can be asked to include, as a command's receipt names it
 *
 * **Details**
 *
 * One write a command committed: the stream and its version after it. The library's `Receipt.commits` entry and its
 * `AtLeast` (node_modules/@alchemy.run/domain/src/Aggregate.ts, `Receipt`; Query.ts, `AtLeast`), by their shape: this
 * package holds no model.
 *
 * @see {@link Commit.Encoded} for the `stream` and `version` fields
 * @category models
 */
export class Commit extends S.Opaque<Commit, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.annotateKey({ description: "The stream the command committed to, such as `Counter/c-1`" }),
    version: S.Finite.annotateKey({ description: "The stream's version after the command" })
  }).pipe(
    $I.annotate("Commit", { description: "A write a read can be asked to include, as a command's receipt names it" })
  )
) {
  /** Whether the view has applied this commit's stream through at least its version. */
  static readonly coveredBy: {
    /**
     * Data-first. Reading a view that has caught up.
     *
     * **Example** (Reading a view that has caught up)
     *
     * ```ts
     * import { Commit } from "@inventory/client/Receipt.schema"
     *
     * const commit = Commit.make({ stream: "inventory", version: 4 })
     *
     * Commit.coveredBy(commit, { stream: "inventory", seq: 4 }) // => true
     * ```
     */
    (commit: Commit, position: { readonly stream: string; readonly seq: number }): boolean
    /**
     * Data-last. Rejecting a position from a different stream.
     *
     * **Example** (Rejecting a position from a different stream)
     *
     * ```ts
     * import { Commit } from "@inventory/client/Receipt.schema"
     *
     * const commit = Commit.make({ stream: "inventory", version: 4 })
     *
     * Commit.coveredBy({ stream: "orders", seq: 8 })(commit) // => false
     * ```
     */
    (position: { readonly stream: string; readonly seq: number }): (commit: Commit) => boolean
  } = dual(
    2,
    (commit: Commit, position: { readonly stream: string; readonly seq: number }): boolean =>
      position.stream === commit.stream && position.seq >= commit.version
  )
}
export declare namespace Commit {
  /**
   * `Commit` on the wire.
   *
   * @see {@link Commit} for the schema that checks the `stream` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly stream: string
    readonly version: number
  }
}

/**
 * A model command's receipt, as far as the kit reads it
 *
 * **Details**
 *
 * What the kit reads of a command's answer: every write it committed. A command an aggregate decides commits one; a
 * decision across instances, one per instance it read. The answer an Api client is given carries no events
 * (node_modules/@alchemy.run/domain/src/Command.ts, the command's `success`): a write that recorded nothing is known by
 * its version, which is the one its stream already had.
 *
 * @see {@link Committed.Encoded} for the `commits` field
 * @category models
 */
export class Committed extends S.Opaque<Committed, { readonly brand: unique symbol }>()(
  S.Struct({
    commits: S.Array(Commit).annotateKey({ description: "Every write the command committed" })
  }).pipe($I.annotate("Committed", { description: "A model command's receipt, as far as the kit reads it" }))
) {
  static readonly is = S.is(this)
}
export declare namespace Committed {
  /**
   * `Committed` on the wire.
   *
   * @see {@link Committed} for the schema that checks the `commits` field
   * @category models
   */
  export interface Encoded {
    readonly commits: ReadonlyArray<Commit.Encoded>
  }
}
