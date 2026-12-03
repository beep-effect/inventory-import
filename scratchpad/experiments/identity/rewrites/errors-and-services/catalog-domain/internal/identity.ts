/**
 * The catalog domain's identity composer, which it has none of today (its 21 service keys are written by hand). Every
 * name `@inventory/catalog-domain` gives starts `@inventory/catalog-domain/`.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Identity composer for `@inventory/catalog-domain`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/catalog-domain")
