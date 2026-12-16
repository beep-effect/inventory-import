/**
 * FaBiO vocabulary constants, built from the pinned `fabio` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * FaBiO namespace IRI, read from the identity registry.
 *
 * **Example** (Read the FaBiO namespace IRI)
 *
 * ```ts
 * import { FABIO_NAMESPACE } from "@beep/rdf/Vocab/Fabio"
 *
 * FABIO_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const FABIO_NAMESPACE = RegistryVocab.fabio.iri

/**
 * FaBiO term locals, read from the identity registry.
 *
 * **Example** (Read the FaBiO term inventory)
 *
 * ```ts
 * import { FABIO_TERMS } from "@beep/rdf/Vocab/Fabio"
 *
 * FABIO_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const FABIO_TERMS = RegistryVocab.fabio.terms

/**
 * Named node for `fabio:Report`.
 *
 * **Example** (Inspect `FABIO_REPORT`)
 *
 * ```ts
 * import { FABIO_REPORT } from "@beep/rdf/Vocab/Fabio"
 *
 * FABIO_REPORT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const FABIO_REPORT = makeNamedNode(`${FABIO_NAMESPACE}Report`)
