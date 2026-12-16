/**
 * Marks that connect schemas to the ontology's registered classes, properties and schemes.
 *
 * **Details**
 *
 * The vocabulary import is type-only. The registry checks the names without loading the vocabulary when a schema
 * uses a mark.
 *
 * @packageDocumentation
 */

import { noTermFor, pathFor, pointerFor } from "@beep/vocabulary/Pointer"
import type { Curie } from "@beep/vocabulary/Vocab"

import type { InvClassVocab, InvConceptCurie, InvPropertyVocab, InvSchemeVocab } from "./Terms.vocab.ts"

/**
 * Points a record, or its subject's id field, at one class of the thread.
 *
 * @category constructors
 */
export const aboutClass = pointerFor<InvClassVocab>()

/**
 * Points a field at one property of the thread: one triple, the subject, the property, the value.
 *
 *
 * @category constructors
 */
export const aboutProperty = pointerFor<InvPropertyVocab>()

/**
 * Points a union of literals at one concept scheme of the thread: each literal is a notation of it.
 *
 *
 * @category constructors
 */
export const aboutScheme = pointerFor<InvSchemeVocab>()

/**
 * Marks a field whose value is reached by a lift: node steps, then one value step, naming only the thread's classes,
 * properties and concepts.
 *
 * **Example** (Reach the role granted to a member)
 *
 * ```ts
 * import { aboutPath } from "@inventory/kernel/TermsPointer"
 *
 * aboutPath([
 *   {
 *     property: "inv:grantedTo",
 *     reverse: true,
 *     node: "inv:Grant",
 *     fixed: [{ property: "inv:grantScope", concept: "inv:GrantScopeKindScheme-organization" }]
 *   },
 *   { property: "inv:grantsRole" }
 * ]).path.length
 * // => 2
 * ```
 *
 * @category constructors
 */
export const aboutPath = pathFor<Curie<InvClassVocab>, Curie<InvPropertyVocab>, InvConceptCurie>()

/**
 * Marks a position that stands for no term, for one of the closed reasons, or that the `party` slice will place.
 *
 * @category constructors
 */
export const noTerm = noTermFor<"party" | "warehouse">()
