/**
 * RDFS vocabulary constants, built from the pinned `rdfs` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * RDFS namespace IRI, read from the identity registry.
 *
 * **Example** (Read the RDFS namespace IRI)
 *
 * ```ts
 * import { RDFS_NAMESPACE } from "@beep/rdf/Vocab/Rdfs"
 *
 * RDFS_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const RDFS_NAMESPACE = RegistryVocab.rdfs.iri

/**
 * RDFS term locals, read from the identity registry.
 *
 * **Example** (Read the RDFS term inventory)
 *
 * ```ts
 * import { RDFS_TERMS } from "@beep/rdf/Vocab/Rdfs"
 *
 * RDFS_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const RDFS_TERMS = RegistryVocab.rdfs.terms

/**
 * Named node for `rdfs:label`.
 *
 * **Example** (Inspect `RDFS_LABEL`)
 *
 * ```ts
 * import { RDFS_LABEL } from "@beep/rdf/Vocab/Rdfs"
 *
 * RDFS_LABEL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDFS_LABEL = makeNamedNode(`${RDFS_NAMESPACE}label`)

/**
 * Named node for `rdfs:comment`.
 *
 * **Example** (Inspect `RDFS_COMMENT`)
 *
 * ```ts
 * import { RDFS_COMMENT } from "@beep/rdf/Vocab/Rdfs"
 *
 * RDFS_COMMENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDFS_COMMENT = makeNamedNode(`${RDFS_NAMESPACE}comment`)

/**
 * Named node for `rdfs:Class`.
 *
 * **Example** (Inspect `RDFS_CLASS`)
 *
 * ```ts
 * import { RDFS_CLASS } from "@beep/rdf/Vocab/Rdfs"
 *
 * RDFS_CLASS.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const RDFS_CLASS = makeNamedNode(`${RDFS_NAMESPACE}Class`)
