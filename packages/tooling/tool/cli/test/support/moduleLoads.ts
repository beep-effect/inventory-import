/**
 * What a source file loads, as the parser reads it: the modules its imports and re-exports name for a value, types
 * left out.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { EcmaScriptModule } from "oxc-parser"

/** The modules loaded as soon as the file is: its imports and its re-exports, in the order they stand. */
export const loadedAtOnce = (module: EcmaScriptModule): ReadonlyArray<string> => {
  const imported = A.filter(
    module.staticImports,
    ({ entries }) => !A.isReadonlyArrayNonEmpty(entries) || A.some(entries, ({ isType }) => !isType)
  )
  const exported = A.flatMap(module.staticExports, ({ entries }) => A.filter(entries, ({ isType }) => !isType))
  return A.appendAll(
    A.map(imported, ({ moduleRequest }) => moduleRequest.value),
    A.map(A.getSomes(A.map(exported, ({ moduleRequest }) => O.fromNullOr(moduleRequest))), ({ value }) => value)
  )
}
