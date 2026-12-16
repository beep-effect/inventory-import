/**
 * A later change or a refutation of an earlier publication.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Revision } from "./Revision.value.ts"

/**
 * A later change or a refutation of an earlier publication.
 *
 * @see {@link Correction.Encoded} for the change tag and any refuted revision.
 * @category models
 */
export const Correction = S.TaggedUnion({
  Changed: {},
  Refuted: { refutes: Revision.annotateKey({ description: "Revision whose claim was wrong." }) }
}).pipe($I.annotate("Correction", { description: "A later change or a refutation of an earlier publication." }))
export type Correction = typeof Correction.Type
export declare namespace Correction {
  /**
   * The Changed case of Correction.
   *
   * @category models
   */
  export type Changed = Extract<Correction, { readonly _tag: "Changed" }>
  /**
   * Encoded fields for Changed.
   *
   * @category models
   */
  export namespace Changed {
    /**
     * The Changed case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Changed"
    }
  }
  /**
   * The Refuted case of Correction.
   *
   * @category models
   */
  export type Refuted = Extract<Correction, { readonly _tag: "Refuted" }>
  /**
   * Encoded fields for Refuted.
   *
   * @category models
   */
  export namespace Refuted {
    /**
     * The Refuted case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refuted"

      readonly refutes: Revision.Encoded
    }
  }
  /**
   * The encoded form of Correction.
   *
   * @see {@link Correction} for requiring a revision when a correction refutes a claim.
   * @category models
   */
  export type Encoded = Changed.Encoded | Refuted.Encoded
}
