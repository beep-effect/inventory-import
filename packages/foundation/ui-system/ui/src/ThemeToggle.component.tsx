/**
 * The button that switches between light and dark.
 * The one thing a reader must not break: the button's label names the theme it will switch to.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import { MoonIcon, SunIcon } from "lucide-react"

import { screenParts } from "./ScreenParts.data.ts"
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
    // The tip repeats the button's name, so it names the button rather than describing it a second time.
    <Tooltip type="label">
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="max-sm:size-11"
            aria-label={`Switch to ${themeWords[next]} theme`}
            onClick={() => setTheme(next)}
          />
        }
      >
        <SunIcon className={screenParts.ThemeToggle.className} />
        <MoonIcon className="dark:hidden" />
      </TooltipTrigger>
      <TooltipContent>Switch to {themeWords[next]} theme</TooltipContent>
    </Tooltip>
  )
}
