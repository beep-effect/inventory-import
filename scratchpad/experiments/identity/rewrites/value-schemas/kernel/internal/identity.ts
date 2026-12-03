/**
 * The composer of `@inventory/kernel`: what its `src/internal/identity.ts` holds, one call with the
 * `package.json` name.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Every name `@inventory/kernel` gives starts `@inventory/kernel/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/kernel")
