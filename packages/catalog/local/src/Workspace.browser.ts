/**
 * The browser and worker exchange only versioned, scoped catalog operations and decoded results.
 *
 * @packageDocumentation
 */

import type { Start } from "./Draft.schema.ts"

/**
 * Start a candidate only after checking the active grant. The browser fetches the engine on this call.
 *
 * @category constructors
 */
export const candidate = (start: Start): Worker => {
  const worker = new Worker(new URL("./Database.main.ts", import.meta.url), { type: "module", name: "private-csv" })
  worker.postMessage(start)
  return worker
}
