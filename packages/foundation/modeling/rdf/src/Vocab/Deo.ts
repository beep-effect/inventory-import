/**
 * DEO vocabulary constants, built from the pinned `deo` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * DEO namespace IRI, read from the identity registry.
 *
 * **Example** (Read the DEO namespace IRI)
 *
 * ```ts
 * import { DEO_NAMESPACE } from "@beep/rdf/Vocab/Deo"
 *
 * DEO_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DEO_NAMESPACE = RegistryVocab.deo.iri

/**
 * DEO term locals, read from the identity registry.
 *
 * **Example** (Read the DEO term inventory)
 *
 * ```ts
 * import { DEO_TERMS } from "@beep/rdf/Vocab/Deo"
 *
 * DEO_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DEO_TERMS = RegistryVocab.deo.terms

/**
 * Named node for `deo:Introduction`.
 *
 * **Example** (Inspect `DEO_INTRODUCTION`)
 *
 * ```ts
 * import { DEO_INTRODUCTION } from "@beep/rdf/Vocab/Deo"
 *
 * DEO_INTRODUCTION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DEO_INTRODUCTION = makeNamedNode(`${DEO_NAMESPACE}Introduction`)
