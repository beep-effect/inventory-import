/**
 * Checks the hover summary of a schema or domain block against the description its annotation publishes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { DocApi } from "../Docs/DocModel.schema.ts"

/**
 * The annotation a doc block takes its lead from.
 *
 * @category getters
 */
export const annotationLead = (api: DocApi) => {
  const schema = O.contains(api.form, "schema")
  const block =
    O.contains(api.form, "class") &&
    O.exists(
      api.category,
      ({ from, role }) => from === "generated" && (role === "models" || role === "errors" || role === "services")
    )
  return schema || block ? O.flatMap(api.annotations, (annotation) => annotation.description) : O.none<string>()
}

/**
 * A description missing from hover, or a hover summary that has drifted.
 *
 * @category getters
 */
export const leadFindings = (api: DocApi) => {
  const description = annotationLead(api)
  if (O.isNone(description)) return []
  const words = (line: string) => line.trim().replace(/\s+/g, " ").replace(/\.$/, "")
  if (O.exists(api.description.lead, (lead) => words(lead) === words(description.value))) return []
  return [{ rule: "lead", message: `Write the annotation description as the lead: ${description.value}` }]
}

/**
 * Counts existing leads whose only difference is whitespace or one final period.
 *
 * @category predicates
 */
export const hasLayoutDifference = (api: DocApi) =>
  O.exists(annotationLead(api), (description) =>
    O.exists(api.description.lead, (lead) => lead !== description && A.isReadonlyArrayEmpty(leadFindings(api)))
  )
