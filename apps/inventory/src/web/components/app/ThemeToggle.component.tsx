/**
 * The button that switches between light and dark.
 * The one thing a reader must not break: the button's label names the theme it will switch to.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import { MoonIcon, SunIcon } from "lucide-react"

import { resolvedTheme, theme } from "@inventory/ui/Theme.atoms"
import { themeWords } from "@inventory/ui/Theme.data"
import { Button } from "@inventory/ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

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
