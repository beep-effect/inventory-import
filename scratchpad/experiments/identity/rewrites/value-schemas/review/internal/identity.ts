/**
 * The composer of `@inventory/review`: what its `src/internal/identity.ts` holds, one call with the
 * `package.json` name.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Every name `@inventory/review` gives starts `@inventory/review/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/review")
