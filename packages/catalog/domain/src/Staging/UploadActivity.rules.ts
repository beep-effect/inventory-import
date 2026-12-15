/**
 * The Activity line for a staged upload, shared by both writers.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { ActivityFact } from "@inventory/kernel/ActivityCatalog"

/**
 * The words recorded in Activity when the upload becomes a draft.
 *
 * @category constructors
 */
export const uploadedLine = (input: { readonly fileName: string; readonly rowCount: number }) => ({
  fact: O.some(ActivityFact.cases.Uploaded.make({ fileName: input.fileName, rows: input.rowCount })),
  action: "UploadedAFile" as const,
  detail: `${input.fileName}: ${input.rowCount} rows staged, nothing imported yet`
})
