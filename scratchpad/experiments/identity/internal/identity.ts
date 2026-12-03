/**
 * The composer of the made-up package `@inventory/probe`: what its `src/internal/identity.ts` would hold, one call
 * with the `package.json` name as a literal.
 *
 * @packageDocumentation
 */
import * as Identity from "../Identity.ts"

/**
 * Every name `@inventory/probe` gives starts `@inventory/probe/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/probe")
