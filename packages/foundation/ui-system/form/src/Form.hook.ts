/**
 * Give TanStack's bound fields and form hook a shared set of React contexts. This module imports neither, so the
 * fields can render without an import cycle.
 * decision: 2026-11-30-a-hook-file-also-holds-the-react-contexts-its-hooks-read
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as Eq from "effect/Equal"

import { createFormHookContexts } from "@tanstack/react-form"

import { boxRefOf } from "./Form.atoms.ts"

/**
 * The shared form and field contexts, with hooks for reading them.
 *
 * @category services
 */
export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

/**
 * The ref a box of `form` is drawn with, which says where the form is drawn. An atom holds it, so a box hands its
 * element the same function on every draw.
 *
 * @category getters
 */
export const useBoxRef = (form: object) => useAtomValue(boxRefOf(Eq.byReferenceUnsafe(form))).ref
