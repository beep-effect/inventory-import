/**
 * An import's id as every block of the review's model takes it: the import, its rows and its groups are keyed by it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * An import's id, as the model's commands take it
 *
 * **Details**
 *
 * An import's id as the model's commands take it: the text of the contract's `ImportId`, under the same brand. The
 * contract checks that an id is a UUID where a request arrives. The prover does not read that check: it tries values
 * the check refuses, and a counterexample that needs one is reported as "not proved" with no state to look at. So the
 * model bounds the text, which the prover reads, and a broken rule comes back with the state and the command.
 *
 * @see {@link ImportKey.Encoded} for the import key supplied as a string
 * @category models
 */
export const ImportKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  S.brand("ImportId"),
  $I.annotate("ImportKey", { description: "An import's id, as the model's commands take it" })
)
export type ImportKey = typeof ImportKey.Type
export declare namespace ImportKey {
  /**
   * The `ImportKey` shape as it is encoded.
   *
   * @see {@link ImportKey} for the schema that checks the import key supplied as a string
   * @category models
   */
  export type Encoded = string
}
