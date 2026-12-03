/**
 * The D1 driver's identity composer. Today `$D1Id` mints `@beep/d1/...` with a file segment between; under the chosen
 * design it is the package's npm name and the name, nothing between.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Identity composer for `@beep/d1`.
 *
 * @category identity
 */
export const $I = Identity.make("@beep/d1")
