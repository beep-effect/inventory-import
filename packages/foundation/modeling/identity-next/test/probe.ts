/**
 * The composer of the made-up package `@inventory/probe`, the one the tests name their fixtures with: what a package's
 * `identity.ts` holds, one call with the `package.json` name as a literal. This package declares nothing of its own,
 * so it has no `identity.ts` among its source's internals, and its tests use this one.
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
