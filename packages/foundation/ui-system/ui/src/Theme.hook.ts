/**
 * The theme read as one hook, for the vendored toaster.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import type { Resolved, Theme } from "./Theme.atoms.ts"
import { resolvedTheme, theme } from "./Theme.atoms.ts"

/** The theme as the vendored toaster and the menus read it: the choice, the theme shown, and how to choose. */
export function useTheme(): {
  readonly theme: Theme
  readonly resolvedTheme: Resolved
  readonly setTheme: (theme: Theme) => void
} {
  return { theme: useAtomValue(theme), resolvedTheme: useAtomValue(resolvedTheme), setTheme: useAtomSet(theme) }
}
