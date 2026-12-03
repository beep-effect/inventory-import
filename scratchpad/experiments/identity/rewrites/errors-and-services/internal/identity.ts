/**
 * The kernel's identity composer: what `packages/kernel/src/internal/identity.ts` holds under the chosen design, one
 * call with the `package.json` name as a literal. Every name the kernel gives starts `@inventory/kernel/`.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../Identity.ts"

/**
 * Identity composer for `@inventory/kernel`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/kernel")
