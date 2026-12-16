/**
 * The provider that keeps the page in the theme while it is drawn.
 *
 * @packageDocumentation
 */

import { useAtomMount } from "@effect/atom-react"

import type * as React from "react"

import { themeOnPage } from "./Theme.atoms.ts"

/**
 * What `ThemeProvider` takes: the page it keeps in the theme.
 *
 * @category models
 */
export type ThemeProviderProps = { readonly children: React.ReactNode }

/**
 * Light by default, dark or system by choice: keeps the page in the theme while it is drawn. The class is set before
 * first paint by index.html. It reads the atom registry, so it sits inside `RegistryProvider`.
 *
 * @category constructors
 */
export function ThemeProvider(props: ThemeProviderProps) {
  useAtomMount(themeOnPage)
  return props.children
}
