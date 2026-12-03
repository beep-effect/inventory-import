/**
 * The composer of `@inventory/app`: what its `src/internal/identity.ts` holds, one call with the
 * `package.json` name.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Every name `@inventory/app` gives starts `@inventory/app/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/app")
