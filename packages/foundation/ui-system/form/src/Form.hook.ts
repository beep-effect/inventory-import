/**
 * TanStack's two React contexts for a form and its boxes, and the two hooks that read them (explorations/module-taxonomy,
 * 2026-11-30, "a hook file also holds the React contexts its hooks read"). The rule this file protects: it imports
 * nothing of this package, so the bound fields and `createFormHook` (`FormApp.hook.ts`) both read the contexts from
 * a leaf and no import cycle can leave a field undefined as the page loads.
 *
 * @packageDocumentation
 */

import { createFormHookContexts } from "@tanstack/react-form"

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()
