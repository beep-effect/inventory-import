/**
 * RDF vocabulary constants, built from the pinned `rdf` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * RDF namespace IRI, read from the identity registry.
 *
 * **Example** (Read the RDF namespace IRI)
 *
 * ```ts
 * import { RDF_NAMESPACE } from "@beep/rdf/Vocab/Rdf"
 *
 * RDF_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const RDF_NAMESPACE = RegistryVocab.rdf.iri

/**
 * RDF term locals, read from the identity registry.
 *
 * **Example** (Read the RDF term inventory)
 *
 * ```ts
 * import { RDF_TERMS } from "@beep/rdf/Vocab/Rdf"
 *
 * RDF_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const RDF_TERMS = RegistryVocab.rdf.terms

/**
 * Named node for `rdf:type`.
 *
 * **Example** (Inspect `RDF_TYPE`)
 *
 * ```ts
 * import { RDF_TYPE } from "@beep/rdf/Vocab/Rdf"
 *
 * RDF_TYPE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDF_TYPE = makeNamedNode(`${RDF_NAMESPACE}type`)

/**
 * Named node for `rdf:first`.
 *
 * **Example** (Inspect `RDF_FIRST`)
 *
 * ```ts
 * import { RDF_FIRST } from "@beep/rdf/Vocab/Rdf"
 *
 * RDF_FIRST.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDF_FIRST = makeNamedNode(`${RDF_NAMESPACE}first`)

/**
 * Named node for `rdf:rest`.
 *
 * **Example** (Inspect `RDF_REST`)
 *
 * ```ts
 * import { RDF_REST } from "@beep/rdf/Vocab/Rdf"
 *
 * RDF_REST.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDF_REST = makeNamedNode(`${RDF_NAMESPACE}rest`)

/**
 * Named node for `rdf:nil`.
 *
 * **Example** (Inspect `RDF_NIL`)
 *
 * ```ts
 * import { RDF_NIL } from "@beep/rdf/Vocab/Rdf"
 *
 * RDF_NIL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDF_NIL = makeNamedNode(`${RDF_NAMESPACE}nil`)
