/**
 * The composer of `@inventory/catalog-domain` (its `package.json` name, read from
 * `packages/catalog/domain/package.json`): what that package's `src/internal/identity.ts` would hold.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../Identity.ts"

/**
 * Every name `@inventory/catalog-domain` gives starts `@inventory/catalog-domain/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/catalog-domain")
