/**
 * Give TanStack's bound fields and form hook a shared set of React contexts. This module imports neither, so the
 * fields can render without an import cycle.
 * decision: 2026-11-30-a-hook-file-also-holds-the-react-contexts-its-hooks-read
 *
 * @packageDocumentation
 */

import { createFormHookContexts } from "@tanstack/react-form"

/**
 * The shared form and field contexts, with hooks for reading them.
 *
 * @category services
 */
export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()
