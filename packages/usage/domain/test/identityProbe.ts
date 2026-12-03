/**
 * The composer of the made-up package `@inventory/probe`, for the identity cases this package holds on behalf of
 * `@beep/identity-next`: the ones that need `LiteralKit`, a `@alchemy.run/domain` block or the kernel's pointer
 * helpers, which that package cannot depend on once `@beep/schema` depends on it. Not this package's own composer,
 * which is still the old one until its sweep (goals/identity).
 *
 * @packageDocumentation
 */

import * as Identity from "@beep/identity-next/Identity"

/**
 * Every name `@inventory/probe` gives starts `@inventory/probe/`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/probe")
