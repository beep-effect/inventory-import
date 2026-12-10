/**
 * DoCO vocabulary constants, built from the pinned `doco` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * DoCO namespace IRI, read from the identity registry.
 *
 * **Example** (Read the DoCO namespace IRI)
 *
 * ```ts
 * import { DOCO_NAMESPACE } from "@beep/rdf/Vocab/Doco"
 *
 * DOCO_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DOCO_NAMESPACE = RegistryVocab.doco.iri

/**
 * DoCO term locals, read from the identity registry.
 *
 * **Example** (Read the DoCO term inventory)
 *
 * ```ts
 * import { DOCO_TERMS } from "@beep/rdf/Vocab/Doco"
 *
 * DOCO_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DOCO_TERMS = RegistryVocab.doco.terms

/**
 * Named node for `doco:Section`.
 *
 * **Example** (Inspect `DOCO_SECTION`)
 *
 * ```ts
 * import { DOCO_SECTION } from "@beep/rdf/Vocab/Doco"
 *
 * DOCO_SECTION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DOCO_SECTION = makeNamedNode(`${DOCO_NAMESPACE}Section`)

/**
 * Named node for `doco:Title`.
 *
 * **Example** (Inspect `DOCO_TITLE`)
 *
 * ```ts
 * import { DOCO_TITLE } from "@beep/rdf/Vocab/Doco"
 *
 * DOCO_TITLE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DOCO_TITLE = makeNamedNode(`${DOCO_NAMESPACE}Title`)
