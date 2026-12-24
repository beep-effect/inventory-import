/**
 * How the queue of review acts settles a refusal of the model's, or waits for what it needs to know.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The queue's disposition for a review command refusal
 *
 * **Details**
 *
 * How the queue settles a refusal or waits for information it needs.
 *
 * @see {@link Outcome.Encoded} for the input alternatives including `"Held"` and `"HeldThenSentAgain"`
 * @category models
 */
export const Outcome = LiteralKit([
  "Held",
  "HeldThenSentAgain",
  "ByTheGroupsRows",
  "SentAgainWithout",
  "PressAgain",
  "StaysUntil",
  "NamedAndDropped",
  "NotSaved"
]).pipe($I.annotate("Outcome", { description: "The queue's disposition for a review command refusal" }))
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The encoded form accepted by the `Outcome` schema.
   *
   * @see {@link Outcome} for the schema that distinguishes the cases including `"Held"` and `"HeldThenSentAgain"`
   * @category models
   */
  export type Encoded =
    | "Held"
    | "HeldThenSentAgain"
    | "ByTheGroupsRows"
    | "SentAgainWithout"
    | "PressAgain"
    | "StaysUntil"
    | "NamedAndDropped"
    | "NotSaved"
}
