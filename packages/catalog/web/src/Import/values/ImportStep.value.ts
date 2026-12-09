/**
 * The four steps of an import an address can name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The step of an import an address names
 *
 * **Details**
 *
 * The steps of an import an address can name, in the order the page shows them.
 *
 * One of the four `ImportStep` names.
 * `ImportStep` in the address.
 *
 * @category models
 */
// literal-case: the step values in the import URL
export const ImportStep = LiteralKit(["upload", "match", "review", "result"]).pipe(
  $I.annotate("ImportStep", {
    description: "The step of an import an address names"
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type ImportStep = typeof ImportStep.Type
export declare namespace ImportStep {
  // literal-case: the step values in the import URL
  /**
   * The four step names accepted in an import address.
   *
   * @category models
   */
  export type Encoded = "upload" | "match" | "review" | "result"
}
