/**
 * A SHA-256 written as lowercase hexadecimal, for every record of the CLI that holds one. The one thing not to break:
 * this module imports nothing of a command, because the prebuilt hook file bundles it and goes stale with each source
 * it holds.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A SHA-256 in lowercase hexadecimal
 *
 * **Details**
 *
 * Sixty-four digits, as the hook's digest writes them.
 *
 * @see {@link Sha256Hex.Encoded} for the sha256 hex supplied as a string
 * @category models
 */
export const Sha256Hex = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  $I.annotate("Sha256Hex", { description: "A SHA-256 in lowercase hexadecimal" })
)

export type Sha256Hex = typeof Sha256Hex.Type
export declare namespace Sha256Hex {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link Sha256Hex} for the schema that checks the sha256hex supplied as a string
   * @category models
   */
  export type Encoded = string
}
