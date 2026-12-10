/**
 * SHACL vocabulary constants, built from the pinned `sh` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * SHACL namespace IRI, read from the identity registry.
 *
 * **Example** (Read the SHACL namespace IRI)
 *
 * ```ts
 * import { SHACL_NAMESPACE } from "@beep/rdf/Vocab/Shacl"
 *
 * SHACL_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const SHACL_NAMESPACE = RegistryVocab.sh.iri

/**
 * SHACL term locals, read from the identity registry.
 *
 * **Example** (Read the SHACL term inventory)
 *
 * ```ts
 * import { SHACL_TERMS } from "@beep/rdf/Vocab/Shacl"
 *
 * SHACL_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const SHACL_TERMS = RegistryVocab.sh.terms

/**
 * Named node for `sh:NodeShape`.
 *
 * **Example** (Inspect `SH_NODE_SHAPE`)
 *
 * ```ts
 * import { SH_NODE_SHAPE } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_NODE_SHAPE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_NODE_SHAPE = makeNamedNode(`${SHACL_NAMESPACE}NodeShape`)

/**
 * Named node for `sh:property`.
 *
 * **Example** (Inspect `SH_PROPERTY`)
 *
 * ```ts
 * import { SH_PROPERTY } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_PROPERTY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_PROPERTY = makeNamedNode(`${SHACL_NAMESPACE}property`)

/**
 * Named node for `sh:path`.
 *
 * **Example** (Inspect `SH_PATH`)
 *
 * ```ts
 * import { SH_PATH } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_PATH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_PATH = makeNamedNode(`${SHACL_NAMESPACE}path`)

/**
 * Named node for `sh:node`.
 *
 * **Example** (Inspect `SH_NODE`)
 *
 * ```ts
 * import { SH_NODE } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_NODE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_NODE = makeNamedNode(`${SHACL_NAMESPACE}node`)

/**
 * Named node for `sh:targetClass`.
 *
 * **Example** (Inspect `SH_TARGET_CLASS`)
 *
 * ```ts
 * import { SH_TARGET_CLASS } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_TARGET_CLASS.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_TARGET_CLASS = makeNamedNode(`${SHACL_NAMESPACE}targetClass`)

/**
 * Named node for `sh:targetNode`.
 *
 * **Example** (Inspect `SH_TARGET_NODE`)
 *
 * ```ts
 * import { SH_TARGET_NODE } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_TARGET_NODE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_TARGET_NODE = makeNamedNode(`${SHACL_NAMESPACE}targetNode`)

/**
 * Named node for `sh:minCount`.
 *
 * **Example** (Inspect `SH_MIN_COUNT`)
 *
 * ```ts
 * import { SH_MIN_COUNT } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_MIN_COUNT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_MIN_COUNT = makeNamedNode(`${SHACL_NAMESPACE}minCount`)

/**
 * Named node for `sh:maxCount`.
 *
 * **Example** (Inspect `SH_MAX_COUNT`)
 *
 * ```ts
 * import { SH_MAX_COUNT } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_MAX_COUNT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_MAX_COUNT = makeNamedNode(`${SHACL_NAMESPACE}maxCount`)

/**
 * Named node for `sh:datatype`.
 *
 * **Example** (Inspect `SH_DATATYPE`)
 *
 * ```ts
 * import { SH_DATATYPE } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_DATATYPE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_DATATYPE = makeNamedNode(`${SHACL_NAMESPACE}datatype`)

/**
 * Named node for `sh:class`.
 *
 * **Example** (Inspect `SH_CLASS`)
 *
 * ```ts
 * import { SH_CLASS } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_CLASS.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_CLASS = makeNamedNode(`${SHACL_NAMESPACE}class`)

/**
 * Named node for `sh:hasValue`.
 *
 * **Example** (Inspect `SH_HAS_VALUE`)
 *
 * ```ts
 * import { SH_HAS_VALUE } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_HAS_VALUE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_HAS_VALUE = makeNamedNode(`${SHACL_NAMESPACE}hasValue`)

/**
 * Named node for `sh:Info`.
 *
 * **Example** (Inspect `SH_INFO`)
 *
 * ```ts
 * import { SH_INFO } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_INFO.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_INFO = makeNamedNode(`${SHACL_NAMESPACE}Info`)

/**
 * Named node for `sh:Warning`.
 *
 * **Example** (Inspect `SH_WARNING`)
 *
 * ```ts
 * import { SH_WARNING } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_WARNING.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_WARNING = makeNamedNode(`${SHACL_NAMESPACE}Warning`)

/**
 * Named node for `sh:MinCountConstraintComponent`.
 *
 * **Example** (Inspect `SH_MIN_COUNT_COMPONENT`)
 *
 * ```ts
 * import { SH_MIN_COUNT_COMPONENT } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_MIN_COUNT_COMPONENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_MIN_COUNT_COMPONENT = makeNamedNode(`${SHACL_NAMESPACE}MinCountConstraintComponent`)

/**
 * Named node for `sh:DatatypeConstraintComponent`.
 *
 * **Example** (Inspect `SH_DATATYPE_COMPONENT`)
 *
 * ```ts
 * import { SH_DATATYPE_COMPONENT } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_DATATYPE_COMPONENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_DATATYPE_COMPONENT = makeNamedNode(`${SHACL_NAMESPACE}DatatypeConstraintComponent`)

/**
 * Named node for `sh:ClassConstraintComponent`.
 *
 * **Example** (Inspect `SH_CLASS_COMPONENT`)
 *
 * ```ts
 * import { SH_CLASS_COMPONENT } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_CLASS_COMPONENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_CLASS_COMPONENT = makeNamedNode(`${SHACL_NAMESPACE}ClassConstraintComponent`)

/**
 * Named node for `sh:HasValueConstraintComponent`.
 *
 * **Example** (Inspect `SH_HAS_VALUE_COMPONENT`)
 *
 * ```ts
 * import { SH_HAS_VALUE_COMPONENT } from "@beep/rdf/Vocab/Shacl"
 *
 * SH_HAS_VALUE_COMPONENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const SH_HAS_VALUE_COMPONENT = makeNamedNode(`${SHACL_NAMESPACE}HasValueConstraintComponent`)
