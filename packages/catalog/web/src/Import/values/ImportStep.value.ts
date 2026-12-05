/**
 * The four steps of an import an address can name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/** The steps of an import an address can name, in the order the page shows them. */
// literal-case: the step values in the import URL
export const ImportStep = LiteralKit(["upload", "match", "review", "result"]).pipe(
  $I.annotate("ImportStep", {
    description: "The step of an import an address names"
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
/** One of the four `ImportStep` names. */
export type ImportStep = typeof ImportStep.Type
/** `ImportStep` in the address. */
export declare namespace ImportStep {
  // literal-case: the step values in the import URL
  export type Encoded = "upload" | "match" | "review" | "result"
}
