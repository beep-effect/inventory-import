/**
 * The registry of the running inventory page.
 *
 * @packageDocumentation
 */

import { appLayer } from "./Api.runtime.ts"
import { rootRegistry } from "./Page.runtime.ts"

/**
 * The atoms' registry: everything a screen holds or reads is an atom in it. One for the page's life, made
 * as the page's code loads, before anything is drawn.
 *
 * @category constants
 */
export const pageRegistry = rootRegistry({ api: appLayer })
