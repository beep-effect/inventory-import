/**
 * The theme read as one hook, for the vendored toaster.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import type { Resolved, Theme } from "./Theme.atoms.ts"
import { resolvedTheme, theme } from "./Theme.atoms.ts"

/** The toaster's own value for each theme (sonner's `theme` prop), as it reads them. */
// literal-case: sonner's theme prop ("light" | "dark" | "system")
const toasterThemes = { Light: "light", Dark: "dark", System: "system" } as const

/** A theme in the toaster's own value. */
type ToasterTheme = (typeof toasterThemes)[Theme]

/**
 * The theme as the vendored toaster reads it: the choice in its own word, the theme shown, and how to choose.
 *
 * @category getters
 */
export function useTheme(): {
  readonly theme: ToasterTheme
  readonly resolvedTheme: Resolved
  readonly setTheme: (theme: Theme) => void
} {
  return {
    theme: toasterThemes[useAtomValue(theme)],
    resolvedTheme: useAtomValue(resolvedTheme),
    setTheme: useAtomSet(theme)
  }
}
