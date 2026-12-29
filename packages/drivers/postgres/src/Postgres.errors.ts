/**
 * The one way a PostgreSQL operation fails for its caller.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A PostgreSQL operation did not finish
 *
 * **Details**
 *
 * It names the operation and nothing else. The statement, its bound values, the address and the password never reach it,
 * so it can be logged whole.
 *
 * **Gotchas**
 *
 * A connection lost while a commit is answered leaves its outcome unknown: the transaction may have been stored. Repeat
 * only work that finds what it already stored.
 *
 * @see {@link PostgresFailure.Encoded} for the shape copied between runtimes.
 * @category errors
 */
export class PostgresFailure extends S.TaggedError<PostgresFailure, { readonly brand: unique symbol }>(
  $I.id("PostgresFailure")
)(
  "PostgresFailure",
  {
    during: S.Literals(["Connect", "Upgrade", "Transaction"]).annotateKey({
      description: "The operation that did not finish"
    })
  },
  { description: "A PostgreSQL operation did not finish" }
) {}

export declare namespace PostgresFailure {
  /**
   * The failure as another runtime reads it.
   *
   * @see {@link PostgresFailure} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PostgresFailure"
    readonly during: "Connect" | "Upgrade" | "Transaction"
  }
}
