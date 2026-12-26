/**
 * How a command that reads the repository in parts gives a finished part's memory back.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"

/**
 * Free the compiler programs nothing refers to any more, now.
 *
 * **Details**
 *
 * Bun collects late while memory is free, so the programs of a scan would pile up although each was released.
 * Node.js needs no help here and has no such call.
 *
 * @category utilities
 */
export const collectReleased = (): void => {
  const runtime: unknown = globalThis
  if (!P.hasProperty(runtime, "Bun") || !P.hasProperty(runtime.Bun, "gc")) return
  if (P.isFunction(runtime.Bun.gc)) runtime.Bun.gc(true)
}
