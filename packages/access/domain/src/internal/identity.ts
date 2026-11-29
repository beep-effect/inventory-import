/**
 * The access domain's identity composer: identifiers read `@beep/inventory/access/domain/...`.
 *
 * @packageDocumentation
 */

import * as Id from "@beep/identity/Id"

/** Identity composer for `@inventory/access-domain`. */
export const $AccessDomainId = Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("domain").$DomainId
