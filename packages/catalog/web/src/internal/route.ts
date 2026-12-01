/**
 * Where an import's step lives in the address. The address helpers themselves are in @/ui-kit/Route.hook.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { parameter } from "@beep/browser/Dom.browser"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

/** The steps of an import an address can name, in the order the page shows them. */
export const ImportStep = LiteralKit(["upload", "match", "review", "result"]).annotate({
  description: "The step of an import an address names"
})
/** One of the four `ImportStep` names. */
export type ImportStep = typeof ImportStep.Type
/** `ImportStep` in the address. */
export declare namespace ImportStep {
  export type Encoded = "upload" | "match" | "review" | "result"
}

/** The step an address names, if it names one of the four: any other text there names none. */
export const stepInAddress = (params: URLSearchParams): O.Option<ImportStep> =>
  O.flatMap(parameter("step")(params), S.decodeUnknownOption(ImportStep))

/**
 * The import an address names, if it names one: `import=` holds an import's id, and anything else there (a link cut
 * short, a typed word) names none and is said so, never sent to the server.
 */
export const importInAddress = (
  params: URLSearchParams
): { readonly id: O.Option<ImportId>; readonly malformed: boolean } => {
  const text = parameter("import")(params)
  if (O.isNone(text)) return { id: O.none(), malformed: false }
  const id = S.decodeOption(ImportId)(text.value)
  return { id, malformed: O.isNone(id) }
}

/** The address of an import's step ("/?import=…&step=review"). */
export const importAddress: {
  (step: ImportStep): (id: ImportId) => string
  (id: ImportId, step: ImportStep): string
} = dual(2, (id: ImportId, step: ImportStep): string => `/?import=${encodeURIComponent(id)}&step=${step}`)
