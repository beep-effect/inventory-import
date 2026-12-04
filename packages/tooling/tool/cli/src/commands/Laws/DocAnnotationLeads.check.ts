/**
 * Checks the hover summary of a schema or domain block against the description its annotation publishes.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { DocApi } from "@beep/doc-model/DocModel.schema"

import { docWords } from "../Docs/DocBlock.rules.ts"

/**
 * The annotation a doc block takes its lead from.
 *
 * @category getters
 */
export const annotationLead = (api: DocApi) => {
  const schema = O.contains(api.form, "Schema")
  const block =
    O.contains(api.form, "Class") &&
    O.exists(
      api.category,
      ({ from, role }) => from === "Generated" && (role === "models" || role === "errors" || role === "services")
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
  if (O.exists(api.description.lead, (lead) => docWords(lead) === docWords(description.value))) return []
  return [{ rule: "lead", message: `Write the annotation description as the lead: ${description.value}` }]
}
