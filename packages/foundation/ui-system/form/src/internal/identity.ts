/**
 * The package's identity composer. The vendored `@beep/identity` makes every root under `@beep`, so the identifiers
 * read `@beep/inventory/form/...`, as the review kit's read `@beep/inventory/review/...`.
 *
 * @packageDocumentation
 */

import * as Id from "@beep/identity/Id"

/** Identity composer for `@inventory/form`. */
export const $FormId = Id.make("inventory").$InventoryId.compose("form").$FormId
