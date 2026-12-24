/**
 * The kinds of problem and proposal shown in a row review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The kinds of problem a row can have. The label is the tag on screen: one or two words, because every kind with
 * rows is a filter above the table and the screen has a budget of words. The catalog words `Problem.reason` in full.
 * `tone` is the kind's usual one; each problem carries its own (`Problem.tone`), since a SKU in lower case is a
 * decision and a SKU "ab-12" is a blocker.
 *
 * @category constants
 */
export const problemKinds = [
  { id: "Missing", label: "Missing", tone: "Blocker" },
  { id: "Column", label: "No column", tone: "Blocker" },
  { id: "Stored", label: "SKU in use", tone: "Blocker" },
  { id: "Sku", label: "SKU", tone: "Blocker" },
  { id: "Name", label: "Name", tone: "Blocker" },
  { id: "Category", label: "Category", tone: "Blocker" },
  { id: "Uom", label: "Unit", tone: "Blocker" },
  { id: "Cost", label: "Cost", tone: "Blocker" },
  { id: "Number", label: "Number", tone: "Blocker" },
  { id: "Dimensions", label: "Dimensions", tone: "Blocker" },
  { id: "Vendors", label: "Vendors", tone: "Blocker" },
  { id: "Boolean", label: "True or false", tone: "Decision" },
  { id: "Date", label: "Date", tone: "Decision" },
  { id: "Discontinued", label: "Discontinued", tone: "Decision" },
  { id: "Tags", label: "Tags", tone: "Decision" },
  { id: "Spaces", label: "Spaces", tone: "Decision" },
  { id: "Changed", label: "Stored differs", tone: "Decision" },
  { id: "Clash", label: "SKU clash", tone: "Decision" },
  { id: "Duplicate", label: "Copy", tone: "Decision" }
] as const
/**
 * The kind under which a row problem or proposal is filed.
 *
 * **Details**
 *
 * The id of one kind of problem ({@link problemKinds}): what a row's problem is filed under on the screen and in the API.
 *
 * @see {@link ProblemKindId.Encoded} for the input alternatives including `"Missing"` and `"Column"`
 * @category models
 */
export const ProblemKindId = LiteralKit(A.map(problemKinds, (kind) => kind.id)).pipe(
  $I.annotate("ProblemKindId", {
    description: "The kind under which a row problem or proposal is filed."
  })
)
export type ProblemKindId = typeof ProblemKindId.Type
export declare namespace ProblemKindId {
  /**
   * The encoded form accepted by the `ProblemKindId` schema.
   *
   * @see {@link ProblemKindId} for the schema that distinguishes the cases including `"Missing"` and `"Column"`
   * @category models
   */
  export type Encoded =
    | "Missing"
    | "Column"
    | "Stored"
    | "Sku"
    | "Name"
    | "Category"
    | "Uom"
    | "Cost"
    | "Number"
    | "Dimensions"
    | "Vendors"
    | "Boolean"
    | "Date"
    | "Discontinued"
    | "Tags"
    | "Spaces"
    | "Changed"
    | "Clash"
    | "Duplicate"
}
