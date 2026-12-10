/**
 * VoID vocabulary constants, built from the pinned `void` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * VoID namespace IRI, read from the identity registry.
 *
 * **Example** (Read the VoID namespace IRI)
 *
 * ```ts
 * import { VOID_NAMESPACE } from "@beep/rdf/Vocab/Void"
 *
 * VOID_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const VOID_NAMESPACE = RegistryVocab.void.iri

/**
 * VoID term locals, read from the identity registry.
 *
 * **Example** (Read the VoID term inventory)
 *
 * ```ts
 * import { VOID_TERMS } from "@beep/rdf/Vocab/Void"
 *
 * VOID_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const VOID_TERMS = RegistryVocab.void.terms

/**
 * Named node for `void:Dataset`.
 *
 * **Example** (Inspect `VOID_DATASET`)
 *
 * ```ts
 * import { VOID_DATASET } from "@beep/rdf/Vocab/Void"
 *
 * VOID_DATASET.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const VOID_DATASET = makeNamedNode(`${VOID_NAMESPACE}Dataset`)

/**
 * Named node for `void:triples`.
 *
 * **Example** (Inspect `VOID_TRIPLES`)
 *
 * ```ts
 * import { VOID_TRIPLES } from "@beep/rdf/Vocab/Void"
 *
 * VOID_TRIPLES.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const VOID_TRIPLES = makeNamedNode(`${VOID_NAMESPACE}triples`)
