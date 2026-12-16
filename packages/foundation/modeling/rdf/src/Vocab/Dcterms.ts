/**
 * Dublin Core Metadata Terms vocabulary constants, built from the pinned `dcterms` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { RegistryVocab } from "../Registry.ts"

/**
 * Dublin Core Metadata Terms namespace IRI, read from the identity registry.
 *
 * **Example** (Read the Dublin Core Metadata Terms namespace IRI)
 *
 * ```ts
 * import { DCTERMS_NAMESPACE } from "@beep/rdf/Vocab/Dcterms"
 *
 * DCTERMS_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DCTERMS_NAMESPACE = RegistryVocab.dcterms.iri

/**
 * Dublin Core Metadata Terms term locals, read from the identity registry.
 *
 * **Example** (Read the Dublin Core Metadata Terms term inventory)
 *
 * ```ts
 * import { DCTERMS_TERMS } from "@beep/rdf/Vocab/Dcterms"
 *
 * DCTERMS_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DCTERMS_TERMS = RegistryVocab.dcterms.terms
