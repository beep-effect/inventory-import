import * as DateTime from "effect/DateTime"
import * as Struct from "effect/Struct"
/** Two generations used to exercise authorization before a sweep deletes a plan. */

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ExpiringConfirmPlan } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"

export const organizationId = "org_sweep"
export const importId = ImportId.make("00000000-0000-4000-8000-000000000001")
export const first = ExpiringConfirmPlan.make({
  organizationId,
  importId,
  commandId: ConfirmId.make("00000000-0000-4000-8000-000000000002"),
  stagedAt: DateTime.makeUnsafe(0),
  generation: "first"
})
export const second = ExpiringConfirmPlan.make({
  organizationId,
  importId,
  commandId: ConfirmId.make("00000000-0000-4000-8000-000000000003"),
  stagedAt: DateTime.makeUnsafe(1),
  generation: "second"
})
export const missing = ExpiringConfirmPlan.make(
  Struct.assign(first, {
    importId: ImportId.make("00000000-0000-4000-8000-000000000005")
  })
)
