/**
 * What a refusal of a command of the catalog's Apis says, as plain data a test compares. Shared by the tests that send
 * every command through an Api as nobody, a viewer and a member of another organization.
 *
 * @packageDocumentation
 */

import { ImportNotFound, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import { NotSignedIn } from "@inventory/kernel/AccessError"

/**
 * What a refusal says, as plain data a test compares; anything else is left as it came, so a diff shows it whole.
 *
 * @category converting
 */
export const told = (refusal: unknown): unknown =>
  NotPermitted.is(refusal)
    ? { refused: refusal._tag, required: refusal.required }
    : ImportNotFound.is(refusal)
      ? { refused: refusal._tag, reason: refusal.reason }
      : NotSignedIn.is(refusal) || ItemNotFound.is(refusal)
        ? { refused: refusal._tag }
        : refusal
