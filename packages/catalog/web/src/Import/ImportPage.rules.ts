/**
 * Which step of an import the page draws, and which steps the person can go to, from the address and what is loaded.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { importAddress } from "./ImportAddress.rules.ts"
import { ImportStep } from "./values/ImportStep.value.ts"

/**
 * What the page knows of the import its address names: whether it names one, whether the import is loaded, and
 * whether it was confirmed (or confirmed and taken back).
 *
 * @category models
 */
type Standing = {
  readonly named: boolean
  readonly loaded: boolean
  readonly imported: boolean
}

const loadedStep = (input: { readonly wanted: O.Option<ImportStep>; readonly imported: boolean }): ImportStep => {
  // Confirmed, or confirmed and taken back: either way the result screen is where it stands.
  if (input.imported) return ImportStep.Enum.result
  return O.contains(input.wanted, "match") ? ImportStep.Enum.match : ImportStep.Enum.review
}

// While the import is on its way the address decides, so a link to a result shows the result's skeleton, not the
// review's.
const awaitedStep = (input: { readonly wanted: O.Option<ImportStep> }): ImportStep => {
  if (O.contains(input.wanted, "match")) return ImportStep.Enum.match
  return O.contains(input.wanted, "result") ? ImportStep.Enum.result : ImportStep.Enum.review
}

/**
 * The step the page draws. An address that names something that is no import is said so on the step it asked for,
 * not answered with the upload screen as if it named none.
 *
 * @category getters
 */
export const importStepOf = (
  input: Standing & { readonly malformed: boolean; readonly wanted: O.Option<ImportStep> }
): ImportStep => {
  if ((!input.named && !input.malformed) || O.contains(input.wanted, "upload")) return ImportStep.Enum.upload
  return input.loaded ? loadedStep(input) : awaitedStep(input)
}

/**
 * Whether the person can go to a step: Upload always; the others once the import is loaded, the result only when it
 * was confirmed and Match and Review only while it is open.
 *
 * @category predicates
 */
export const stepReachable = (input: Standing & { readonly value: ImportStep }): boolean =>
  input.value === "upload" || (input.named && input.loaded && (input.value === "result") === input.imported)

/**
 * Where a step the person picked takes them: Upload is the first screen with no import named, and every step of a
 * named import is its own address; with no import named only Upload goes anywhere.
 *
 * @category getters
 */
export const stepAddress = (input: {
  readonly importId: O.Option<ImportId>
  readonly to: ImportStep
}): O.Option<string> =>
  ImportStep.is.upload(input.to) && O.isNone(input.importId)
    ? O.some("/")
    : O.map(input.importId, (id) => importAddress(id, input.to))
