/**
 * The one composer of the made-up package `@inventory/probe`: one call, its npm name as a literal. A law compares the
 * literal with `package.json`'s `name`.
 *
 * @packageDocumentation
 */
import * as Identity from "../Identity.ts"

/** Names everything `@inventory/probe` declares: `$I("Shelf").id` is `"@inventory/probe/Shelf"`. */
export const $I = Identity.make("@inventory/probe")
