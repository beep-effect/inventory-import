/**
 * What one edit form holds; a later value from outside does not move it.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import { EditText } from "./values/EditText.value.ts"

/**
 * What one edit form holds; a later value from outside does not move it.
 *
 * @category constructors
 */
export const EditScope = ScopedAtom.make((opened: string) => Atom.make(EditText.codec.read(opened)))
