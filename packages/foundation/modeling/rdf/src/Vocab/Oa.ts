/**
 * Web Annotation (OA) vocabulary constants, built from the pinned `oa` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * Web Annotation (OA) namespace IRI, read from the identity registry.
 *
 * **Example** (Read the Web Annotation (OA) namespace IRI)
 *
 * ```ts
 * import { OA_NAMESPACE } from "@beep/rdf/Vocab/Oa"
 *
 * OA_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const OA_NAMESPACE = RegistryVocab.oa.iri

/**
 * Web Annotation (OA) term locals, read from the identity registry.
 *
 * **Example** (Read the Web Annotation (OA) term inventory)
 *
 * ```ts
 * import { OA_TERMS } from "@beep/rdf/Vocab/Oa"
 *
 * OA_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const OA_TERMS = RegistryVocab.oa.terms

/**
 * Named node for `oa:Annotation`.
 *
 * **Example** (Inspect `OA_ANNOTATION`)
 *
 * ```ts
 * import { OA_ANNOTATION } from "@beep/rdf/Vocab/Oa"
 *
 * OA_ANNOTATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const OA_ANNOTATION = makeNamedNode(`${OA_NAMESPACE}Annotation`)

/**
 * Named node for `oa:hasTarget`.
 *
 * **Example** (Inspect `OA_HAS_TARGET`)
 *
 * ```ts
 * import { OA_HAS_TARGET } from "@beep/rdf/Vocab/Oa"
 *
 * OA_HAS_TARGET.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const OA_HAS_TARGET = makeNamedNode(`${OA_NAMESPACE}hasTarget`)

/**
 * Named node for `oa:hasSelector`.
 *
 * **Example** (Inspect `OA_HAS_SELECTOR`)
 *
 * ```ts
 * import { OA_HAS_SELECTOR } from "@beep/rdf/Vocab/Oa"
 *
 * OA_HAS_SELECTOR.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const OA_HAS_SELECTOR = makeNamedNode(`${OA_NAMESPACE}hasSelector`)
