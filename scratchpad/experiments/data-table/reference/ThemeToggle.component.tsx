/**
 * Today's theme switch, carried from the app's shell (apps/inventory/src/web/Shell/ThemeToggle.component.tsx) as it is,
 * so the scratch page reaches the dark theme the way the app does: light by default, dark by choice.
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
