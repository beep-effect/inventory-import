/**
 * The browser and worker exchange only versioned, scoped catalog operations and decoded results.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Start } from "./Draft.schema.ts"

/**
 * Start a candidate only after checking the active grant. The browser fetches the engine on this call.
 *
 * **Details**
 *
 * None when the browser refuses the worker or the start cannot be encoded.
 *
 * **Gotchas**
 *
 * A message is copied by structured clone, which strips an `Option` of its prototype. The worker cannot read such a
 * copy, so the encoded form is posted.
 *
 * @category constructors
 */
export const candidate = (start: Start): O.Option<Worker> =>
  O.flatMap(
    Start.encodeOption(start),
    O.liftThrowable((message) => {
      const worker = new Worker(new URL("./Database.main.ts", import.meta.url), { type: "module", name: "private-csv" })
      worker.postMessage(message)
      return worker
    })
  )
