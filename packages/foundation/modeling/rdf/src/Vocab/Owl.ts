/**
 * OWL 2 vocabulary constants, built from the pinned `owl` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * OWL 2 namespace IRI, read from the identity registry.
 *
 * **Example** (Read the OWL 2 namespace IRI)
 *
 * ```ts
 * import { OWL_NAMESPACE } from "@beep/rdf/Vocab/Owl"
 *
 * OWL_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const OWL_NAMESPACE = RegistryVocab.owl.iri

/**
 * OWL 2 term locals, read from the identity registry.
 *
 * **Example** (Read the OWL 2 term inventory)
 *
 * ```ts
 * import { OWL_TERMS } from "@beep/rdf/Vocab/Owl"
 *
 * OWL_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const OWL_TERMS = RegistryVocab.owl.terms

/**
 * Named node for `owl:Class`.
 *
 * **Example** (Inspect `OWL_CLASS`)
 *
 * ```ts
 * import { OWL_CLASS } from "@beep/rdf/Vocab/Owl"
 *
 * OWL_CLASS.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const OWL_CLASS = makeNamedNode(`${OWL_NAMESPACE}Class`)

/**
 * Named node for `owl:ObjectProperty`.
 *
 * **Example** (Inspect `OWL_OBJECT_PROPERTY`)
 *
 * ```ts
 * import { OWL_OBJECT_PROPERTY } from "@beep/rdf/Vocab/Owl"
 *
 * OWL_OBJECT_PROPERTY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const OWL_OBJECT_PROPERTY = makeNamedNode(`${OWL_NAMESPACE}ObjectProperty`)

/**
 * Named node for `owl:DatatypeProperty`.
 *
 * **Example** (Inspect `OWL_DATATYPE_PROPERTY`)
 *
 * ```ts
 * import { OWL_DATATYPE_PROPERTY } from "@beep/rdf/Vocab/Owl"
 *
 * OWL_DATATYPE_PROPERTY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const OWL_DATATYPE_PROPERTY = makeNamedNode(`${OWL_NAMESPACE}DatatypeProperty`)
