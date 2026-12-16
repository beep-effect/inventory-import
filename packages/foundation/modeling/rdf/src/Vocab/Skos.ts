/**
 * SKOS vocabulary constants, built from the pinned `skos` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * SKOS namespace IRI, read from the identity registry.
 *
 * **Example** (Read the SKOS namespace IRI)
 *
 * ```ts
 * import { SKOS_NAMESPACE } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const SKOS_NAMESPACE = RegistryVocab.skos.iri

/**
 * SKOS term locals, read from the identity registry.
 *
 * **Example** (Read the SKOS term inventory)
 *
 * ```ts
 * import { SKOS_TERMS } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const SKOS_TERMS = RegistryVocab.skos.terms

/**
 * Named node for `skos:Concept`.
 *
 * **Example** (Inspect `SKOS_CONCEPT`)
 *
 * ```ts
 * import { SKOS_CONCEPT } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_CONCEPT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_CONCEPT = makeNamedNode(`${SKOS_NAMESPACE}Concept`)

/**
 * Named node for `skos:ConceptScheme`.
 *
 * **Example** (Inspect `SKOS_CONCEPT_SCHEME`)
 *
 * ```ts
 * import { SKOS_CONCEPT_SCHEME } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_CONCEPT_SCHEME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_CONCEPT_SCHEME = makeNamedNode(`${SKOS_NAMESPACE}ConceptScheme`)

/**
 * Named node for `skos:prefLabel`.
 *
 * **Example** (Inspect `SKOS_PREF_LABEL`)
 *
 * ```ts
 * import { SKOS_PREF_LABEL } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_PREF_LABEL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_PREF_LABEL = makeNamedNode(`${SKOS_NAMESPACE}prefLabel`)

/**
 * Named node for `skos:altLabel`.
 *
 * **Example** (Inspect `SKOS_ALT_LABEL`)
 *
 * ```ts
 * import { SKOS_ALT_LABEL } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_ALT_LABEL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_ALT_LABEL = makeNamedNode(`${SKOS_NAMESPACE}altLabel`)

/**
 * Named node for `skos:hiddenLabel`.
 *
 * **Example** (Inspect `SKOS_HIDDEN_LABEL`)
 *
 * ```ts
 * import { SKOS_HIDDEN_LABEL } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_HIDDEN_LABEL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_HIDDEN_LABEL = makeNamedNode(`${SKOS_NAMESPACE}hiddenLabel`)

/**
 * Named node for `skos:definition`.
 *
 * **Example** (Inspect `SKOS_DEFINITION`)
 *
 * ```ts
 * import { SKOS_DEFINITION } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_DEFINITION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_DEFINITION = makeNamedNode(`${SKOS_NAMESPACE}definition`)

/**
 * Named node for `skos:scopeNote`.
 *
 * **Example** (Inspect `SKOS_SCOPE_NOTE`)
 *
 * ```ts
 * import { SKOS_SCOPE_NOTE } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_SCOPE_NOTE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_SCOPE_NOTE = makeNamedNode(`${SKOS_NAMESPACE}scopeNote`)

/**
 * Named node for `skos:editorialNote`.
 *
 * **Example** (Inspect `SKOS_EDITORIAL_NOTE`)
 *
 * ```ts
 * import { SKOS_EDITORIAL_NOTE } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_EDITORIAL_NOTE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_EDITORIAL_NOTE = makeNamedNode(`${SKOS_NAMESPACE}editorialNote`)

/**
 * Named node for `skos:historyNote`.
 *
 * **Example** (Inspect `SKOS_HISTORY_NOTE`)
 *
 * ```ts
 * import { SKOS_HISTORY_NOTE } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_HISTORY_NOTE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_HISTORY_NOTE = makeNamedNode(`${SKOS_NAMESPACE}historyNote`)

/**
 * Named node for `skos:broader`.
 *
 * **Example** (Inspect `SKOS_BROADER`)
 *
 * ```ts
 * import { SKOS_BROADER } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_BROADER.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_BROADER = makeNamedNode(`${SKOS_NAMESPACE}broader`)

/**
 * Named node for the SKOS `narrower` term.
 *
 * **Example** (Inspect `SKOS_NARROWER`)
 *
 * ```ts
 * import { SKOS_NARROWER } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_NARROWER.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_NARROWER = makeNamedNode(`${SKOS_NAMESPACE}narrower`)

/**
 * Named node for `skos:related`.
 *
 * **Example** (Inspect `SKOS_RELATED`)
 *
 * ```ts
 * import { SKOS_RELATED } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_RELATED.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_RELATED = makeNamedNode(`${SKOS_NAMESPACE}related`)

/**
 * Named node for `skos:exactMatch`.
 *
 * **Example** (Inspect `SKOS_EXACT_MATCH`)
 *
 * ```ts
 * import { SKOS_EXACT_MATCH } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_EXACT_MATCH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_EXACT_MATCH = makeNamedNode(`${SKOS_NAMESPACE}exactMatch`)

/**
 * Named node for `skos:closeMatch`.
 *
 * **Example** (Inspect `SKOS_CLOSE_MATCH`)
 *
 * ```ts
 * import { SKOS_CLOSE_MATCH } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_CLOSE_MATCH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_CLOSE_MATCH = makeNamedNode(`${SKOS_NAMESPACE}closeMatch`)

/**
 * Named node for `skos:broadMatch`.
 *
 * **Example** (Inspect `SKOS_BROAD_MATCH`)
 *
 * ```ts
 * import { SKOS_BROAD_MATCH } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_BROAD_MATCH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_BROAD_MATCH = makeNamedNode(`${SKOS_NAMESPACE}broadMatch`)

/**
 * Named node for `skos:narrowMatch`.
 *
 * **Example** (Inspect `SKOS_NARROW_MATCH`)
 *
 * ```ts
 * import { SKOS_NARROW_MATCH } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_NARROW_MATCH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_NARROW_MATCH = makeNamedNode(`${SKOS_NAMESPACE}narrowMatch`)

/**
 * Named node for `skos:relatedMatch`.
 *
 * **Example** (Inspect `SKOS_RELATED_MATCH`)
 *
 * ```ts
 * import { SKOS_RELATED_MATCH } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_RELATED_MATCH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_RELATED_MATCH = makeNamedNode(`${SKOS_NAMESPACE}relatedMatch`)

/**
 * Named node for `skos:inScheme`.
 *
 * **Example** (Inspect `SKOS_IN_SCHEME`)
 *
 * ```ts
 * import { SKOS_IN_SCHEME } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_IN_SCHEME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_IN_SCHEME = makeNamedNode(`${SKOS_NAMESPACE}inScheme`)

/**
 * Named node for the SKOS `hasTopConcept` term.
 *
 * **Example** (Inspect `SKOS_HAS_TOP_CONCEPT`)
 *
 * ```ts
 * import { SKOS_HAS_TOP_CONCEPT } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_HAS_TOP_CONCEPT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_HAS_TOP_CONCEPT = makeNamedNode(`${SKOS_NAMESPACE}hasTopConcept`)

/**
 * Named node for `skos:topConceptOf`.
 *
 * **Example** (Inspect `SKOS_TOP_CONCEPT_OF`)
 *
 * ```ts
 * import { SKOS_TOP_CONCEPT_OF } from "@beep/rdf/Vocab/Skos"
 *
 * SKOS_TOP_CONCEPT_OF.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SKOS_TOP_CONCEPT_OF = makeNamedNode(`${SKOS_NAMESPACE}topConceptOf`)
