/**
 * CiTO vocabulary constants, built from the pinned `cito` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * CiTO namespace IRI, read from the identity registry.
 *
 * **Example** (Read the CiTO namespace IRI)
 *
 * ```ts
 * import { CITO_NAMESPACE } from "@beep/rdf/Vocab/Cito"
 *
 * CITO_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const CITO_NAMESPACE = RegistryVocab.cito.iri

/**
 * CiTO term locals, read from the identity registry.
 *
 * **Example** (Read the CiTO term inventory)
 *
 * ```ts
 * import { CITO_TERMS } from "@beep/rdf/Vocab/Cito"
 *
 * CITO_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const CITO_TERMS = RegistryVocab.cito.terms

/**
 * Named node for `cito:citesAsEvidence`.
 *
 * **Example** (Inspect `CITO_CITES_AS_EVIDENCE`)
 *
 * ```ts
 * import { CITO_CITES_AS_EVIDENCE } from "@beep/rdf/Vocab/Cito"
 *
 * CITO_CITES_AS_EVIDENCE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const CITO_CITES_AS_EVIDENCE = makeNamedNode(`${CITO_NAMESPACE}citesAsEvidence`)
