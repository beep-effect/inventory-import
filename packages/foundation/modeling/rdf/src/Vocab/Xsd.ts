/**
 * XSD vocabulary constants, built from the pinned `xsd` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * XSD namespace IRI, read from the identity registry.
 *
 * **Example** (Read the XSD namespace IRI)
 *
 * ```ts
 * import { XSD_NAMESPACE } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const XSD_NAMESPACE = RegistryVocab.xsd.iri

/**
 * XSD term locals, read from the identity registry.
 *
 * **Example** (Read the XSD term inventory)
 *
 * ```ts
 * import { XSD_TERMS } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const XSD_TERMS = RegistryVocab.xsd.terms

/**
 * Named node for `xsd:string`.
 *
 * **Example** (Inspect `XSD_STRING`)
 *
 * ```ts
 * import { XSD_STRING } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_STRING.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const XSD_STRING = makeNamedNode(`${XSD_NAMESPACE}string`)

/**
 * Named node for `xsd:anyURI`.
 *
 * **Example** (Inspect `XSD_ANY_URI`)
 *
 * ```ts
 * import { XSD_ANY_URI } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_ANY_URI.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const XSD_ANY_URI = makeNamedNode(`${XSD_NAMESPACE}anyURI`)

/**
 * Named node for `xsd:boolean`.
 *
 * **Example** (Inspect `XSD_BOOLEAN`)
 *
 * ```ts
 * import { XSD_BOOLEAN } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_BOOLEAN.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const XSD_BOOLEAN = makeNamedNode(`${XSD_NAMESPACE}boolean`)

/**
 * Named node for `xsd:integer`.
 *
 * **Example** (Inspect `XSD_INTEGER`)
 *
 * ```ts
 * import { XSD_INTEGER } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_INTEGER.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const XSD_INTEGER = makeNamedNode(`${XSD_NAMESPACE}integer`)

/**
 * Named node for `xsd:double`.
 *
 * **Example** (Inspect `XSD_DOUBLE`)
 *
 * ```ts
 * import { XSD_DOUBLE } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_DOUBLE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const XSD_DOUBLE = makeNamedNode(`${XSD_NAMESPACE}double`)

/**
 * Named node for `xsd:dateTime`.
 *
 * **Example** (Inspect `XSD_DATE_TIME`)
 *
 * ```ts
 * import { XSD_DATE_TIME } from "@beep/rdf/Vocab/Xsd"
 *
 * XSD_DATE_TIME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const XSD_DATE_TIME = makeNamedNode(`${XSD_NAMESPACE}dateTime`)
