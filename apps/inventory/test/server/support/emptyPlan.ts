/**
 * A confirm's staged plan with no rows, for the tests of the stores that hold plans: what they check is the plan's
 * place, its digest and when it expires, never its rows.
 *
 * @packageDocumentation
 */

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"

/** The empty plan of `importId`, staged under the id its confirm would be sent with. */
export const emptyPlanOf = (input: {
  readonly importId: ImportId
  readonly commandId: ConfirmId
  readonly digest: string
}): StagedConfirmPlan =>
  StagedConfirmPlan.make({
    commandId: input.commandId,
    seen: 2,
    shown: "shown",
    planAt: 3,
    digest: input.digest,
    plan: ConfirmPlan.make({ draft: input.importId, rows: [] }),
    replacements: []
  })
