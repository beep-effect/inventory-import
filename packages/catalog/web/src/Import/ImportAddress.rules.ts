/**
 * Where an import and its step live in the address: what an address names, and the address of an import's step.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { parameter } from "@beep/browser/Dom"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { ImportStep } from "./values/ImportStep.value.ts"

/**
 * The step an address names, if it names one of the four: any other text there names none.
 *
 * @category getters
 */
export const stepInAddress = (params: URLSearchParams): O.Option<ImportStep> =>
  O.flatMap(parameter("step")(params), S.decodeUnknownOption(ImportStep))

/**
 * The import an address names, if it names one: `import=` holds an import's id, and anything else there (a link cut
 * short, a typed word) names none and is said so, never sent to the server.
 *
 * @category getters
 */
export const importInAddress = (
  params: URLSearchParams
): { readonly id: O.Option<ImportId>; readonly malformed: boolean } => {
  const text = parameter("import")(params)
  if (O.isNone(text)) return { id: O.none(), malformed: false }
  const id = S.decodeOption(ImportId)(text.value)
  return { id, malformed: O.isNone(id) }
}

/**
 * The address of an import's step ("/?import=…&step=review").
 *
 * @category formatting
 */
export const importAddress: {
  (step: ImportStep): (id: ImportId) => string
  (id: ImportId, step: ImportStep): string
} = dual(2, (id: ImportId, step: ImportStep): string => `/?import=${encodeURIComponent(id)}&step=${step}`)
