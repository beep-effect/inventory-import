/**
 * The app's identity composer. `@inventory/app` holds two source trees (`apps/inventory/src` and
 * `apps/inventory/cli/src`) and one `package.json`, so both share this one composer: a name the CLI gives must not
 * repeat one the Worker gives.
 *
 * @packageDocumentation
 */
import * as Identity from "../../../../Identity.ts"

/**
 * Identity composer for `@inventory/app`.
 *
 * @category identity
 */
export const $I = Identity.make("@inventory/app")
