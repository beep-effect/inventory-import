/**
 * DCAT vocabulary constants, built from the pinned `dcat` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * DCAT namespace IRI, read from the identity registry.
 *
 * **Example** (Read the DCAT namespace IRI)
 *
 * ```ts
 * import { DCAT_NAMESPACE } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DCAT_NAMESPACE = RegistryVocab.dcat.iri

/**
 * DCAT term locals, read from the identity registry.
 *
 * **Example** (Read the DCAT term inventory)
 *
 * ```ts
 * import { DCAT_TERMS } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const DCAT_TERMS = RegistryVocab.dcat.terms

/**
 * Named node for `dcat:Catalog`.
 *
 * **Example** (Inspect `DCAT_CATALOG`)
 *
 * ```ts
 * import { DCAT_CATALOG } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_CATALOG.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_CATALOG = makeNamedNode(`${DCAT_NAMESPACE}Catalog`)

/**
 * Named node for `dcat:Dataset`.
 *
 * **Example** (Inspect `DCAT_DATASET`)
 *
 * ```ts
 * import { DCAT_DATASET } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_DATASET.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_DATASET = makeNamedNode(`${DCAT_NAMESPACE}Dataset`)

/**
 * Named node for `dcat:Distribution`.
 *
 * **Example** (Inspect `DCAT_DISTRIBUTION`)
 *
 * ```ts
 * import { DCAT_DISTRIBUTION } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_DISTRIBUTION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_DISTRIBUTION = makeNamedNode(`${DCAT_NAMESPACE}Distribution`)

/**
 * Named node for `dcat:DataService`.
 *
 * **Example** (Inspect `DCAT_DATA_SERVICE`)
 *
 * ```ts
 * import { DCAT_DATA_SERVICE } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_DATA_SERVICE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_DATA_SERVICE = makeNamedNode(`${DCAT_NAMESPACE}DataService`)

/**
 * Named node for `dcat:downloadURL`.
 *
 * **Example** (Inspect `DCAT_DOWNLOAD_URL`)
 *
 * ```ts
 * import { DCAT_DOWNLOAD_URL } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_DOWNLOAD_URL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_DOWNLOAD_URL = makeNamedNode(`${DCAT_NAMESPACE}downloadURL`)

/**
 * Named node for `dcat:accessURL`.
 *
 * **Example** (Inspect `DCAT_ACCESS_URL`)
 *
 * ```ts
 * import { DCAT_ACCESS_URL } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_ACCESS_URL.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_ACCESS_URL = makeNamedNode(`${DCAT_NAMESPACE}accessURL`)

/**
 * Named node for `dcat:mediaType`.
 *
 * **Example** (Inspect `DCAT_MEDIA_TYPE`)
 *
 * ```ts
 * import { DCAT_MEDIA_TYPE } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_MEDIA_TYPE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_MEDIA_TYPE = makeNamedNode(`${DCAT_NAMESPACE}mediaType`)

/**
 * Named node for `dcat:byteSize`.
 *
 * **Example** (Inspect `DCAT_BYTE_SIZE`)
 *
 * ```ts
 * import { DCAT_BYTE_SIZE } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_BYTE_SIZE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_BYTE_SIZE = makeNamedNode(`${DCAT_NAMESPACE}byteSize`)

/**
 * Named node for `dcat:distribution`.
 *
 * **Example** (Inspect `DCAT_DISTRIBUTION_PREDICATE`)
 *
 * ```ts
 * import { DCAT_DISTRIBUTION_PREDICATE } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_DISTRIBUTION_PREDICATE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_DISTRIBUTION_PREDICATE = makeNamedNode(`${DCAT_NAMESPACE}distribution`)

/**
 * Named node for `dcat:dataset`.
 *
 * **Example** (Inspect `DCAT_DATASET_PREDICATE`)
 *
 * ```ts
 * import { DCAT_DATASET_PREDICATE } from "@beep/rdf/Vocab/Dcat"
 *
 * DCAT_DATASET_PREDICATE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const DCAT_DATASET_PREDICATE = makeNamedNode(`${DCAT_NAMESPACE}dataset`)
