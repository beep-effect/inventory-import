/**
 * The button that switches between light and dark.
 * The one thing a reader must not break: the button's label names the theme it will switch to.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import { MoonIcon, SunIcon } from "lucide-react"

import { resolvedTheme, theme } from "./Theme.atoms.ts"
import { themeWords } from "./Theme.data.ts"
import { Button } from "./components/button.tsx"
import { Tooltip, TooltipContent, TooltipTrigger } from "./components/tooltip.tsx"

/**
 * Switches the page theme and labels the button with the theme it will activate.
 *
 * @category constructors
 */
export function ThemeToggle() {
  const setTheme = useAtomSet(theme)
  const next = useAtomValue(resolvedTheme) === "Dark" ? "Light" : "Dark"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Switch to ${themeWords[next]} theme`}
          onClick={() => setTheme(next)}
        >
          <SunIcon className="hidden dark:block" />
          <MoonIcon className="dark:hidden" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Switch to {themeWords[next]} theme</TooltipContent>
    </Tooltip>
  )
}
