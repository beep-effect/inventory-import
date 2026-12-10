/**
 * The parent job carried by a question row.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { $I } from "../../../internal/identity.ts"

/**
 * A review question belonging to one parent job
 *
 * **Details**
 *
 * A job question keeps the fixture's complete row and requires the parent job named by its cells.
 *
 * @category models
 */
export const JobQuestion = ReviewRow.mapFields((fields) => ({
  ...fields,
  cells: S.StructWithRest(
    S.Struct({ job: S.String.annotateKey({ description: "Parent job whose lines are left out together" }) }),
    [S.Record(S.String, S.String)]
  ).annotateKey({ description: "Reviewed cells with the parent job required; other columns remain open" })
})).pipe(
  $I.annotate("JobQuestion", { description: "A review question belonging to one parent job" }),
  withStatics((schema) => ({
    Decoded: S.toType(schema).pipe(withStatics((decoded) => ({ decodeUnknownOption: S.decodeUnknownOption(decoded) })))
  }))
)

export type JobQuestion = typeof JobQuestion.Type

export declare namespace JobQuestion {
  /**
   * The original question row with its parent job in the cells.
   *
   * @category models
   */
  export interface Encoded extends ReviewRow.Encoded {
    readonly cells: { readonly [column: string]: string; readonly job: string }
  }
}
