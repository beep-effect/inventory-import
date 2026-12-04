/**
 * The four steps of an import an address can name.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The step of an import an address names
 *
 * **Details**
 *
 * The steps of an import an address can name, in the order the page shows them.
 *
 * @category models
 */
// literal-case: the step values in the import URL
export const ImportStep = LiteralKit(["upload", "match", "review", "result"]).pipe(
  $I.annotate("ImportStep", {
    description: "The step of an import an address names"
  })
)
/** One of the four `ImportStep` names. */
export type ImportStep = typeof ImportStep.Type
/** `ImportStep` in the address. */
export declare namespace ImportStep {
  // literal-case: the step values in the import URL
  export type Encoded = "upload" | "match" | "review" | "result"
}
