/**
 * The composer of `@inventory/catalog-domain`: what its `src/internal/identity.ts` holds, one call with the
 * `package.json` name.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Every name `@inventory/catalog-domain` gives starts `@inventory/catalog-domain/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/catalog-domain")
