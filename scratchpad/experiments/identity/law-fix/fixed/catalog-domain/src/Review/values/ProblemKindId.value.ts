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
 * rows is a filter above the table and the screen has a budget of words. The full sentence is `Problem.message`.
 * `tone` is the kind's usual one; each problem carries its own (`Problem.tone`), since a SKU in lower case is a
 * decision and a SKU "ab-12" is a blocker.
 */
export const problemKinds = [
  { id: "missing", label: "Missing", tone: "blocker" },
  { id: "column", label: "No column", tone: "blocker" },
  { id: "stored", label: "SKU in use", tone: "blocker" },
  { id: "sku", label: "SKU", tone: "blocker" },
  { id: "name", label: "Name", tone: "blocker" },
  { id: "category", label: "Category", tone: "blocker" },
  { id: "uom", label: "Unit", tone: "blocker" },
  { id: "cost", label: "Cost", tone: "blocker" },
  { id: "number", label: "Number", tone: "blocker" },
  { id: "dimensions", label: "Dimensions", tone: "blocker" },
  { id: "vendors", label: "Vendors", tone: "blocker" },
  { id: "boolean", label: "True or false", tone: "decision" },
  { id: "date", label: "Date", tone: "decision" },
  { id: "discontinued", label: "Discontinued", tone: "decision" },
  { id: "tags", label: "Tags", tone: "decision" },
  { id: "spaces", label: "Spaces", tone: "decision" },
  { id: "changed", label: "Stored differs", tone: "decision" },
  { id: "clash", label: "SKU clash", tone: "decision" },
  { id: "duplicate", label: "Copy", tone: "decision" }
] as const
/** The id of one kind of problem (`problemKinds`): what a row's problem is filed under on the screen and in the API. */
export const ProblemKindId = LiteralKit(A.map(problemKinds, (kind) => kind.id)).pipe($I.annotate("ProblemKindId", {
  description: "The kind under which a row problem or proposal is filed."
}))
/** The decoded kind of a row problem or proposal. */
export type ProblemKindId = typeof ProblemKindId.Type
/** A problem kind on the wire. */
export declare namespace ProblemKindId {
  export type Encoded =
    | "missing"
    | "column"
    | "stored"
    | "sku"
    | "name"
    | "category"
    | "uom"
    | "cost"
    | "number"
    | "dimensions"
    | "vendors"
    | "boolean"
    | "date"
    | "discontinued"
    | "tags"
    | "spaces"
    | "changed"
    | "clash"
    | "duplicate"
}
