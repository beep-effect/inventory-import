/**
 * bombadil-import-screens: a first probe. Replace `canEdit` with what you are trying. Any package of the repository is imported by
 * its name, as `@inventory/kernel/Role` is here.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"

/** Whether someone with this role may change a record. */
export const canEdit = (role: Role): boolean => hasRole(role, "editor")

/** The same question as an Effect, so the test shows both ways of asking. */
export const askCanEdit = Effect.fn("BombadilImportScreens.askCanEdit")(function* (
  role: Role
): Effect.fn.Return<boolean> {
  yield* Effect.logDebug(`asked about ${role}`)
  return canEdit(role)
})
