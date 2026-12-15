/**
 * The account menu's choices: the themes and the languages. The pages are in `Pages.data.ts`, kept apart because the
 * theme reaches browser code and a rule over the pages is type-checked without the browser's types.
 *
 * @packageDocumentation
 */

import type { LucideIcon } from "lucide-react"
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react"

import { LocaleTag, readerTags } from "@beep/locale/LocaleTag"

import type { Theme } from "@inventory/ui/Theme.atoms"

/**
 * The theme choices and icons in the account menu.
 *
 * @category constants
 */
export const themes: ReadonlyArray<{ readonly value: Theme; readonly label: string; readonly icon: LucideIcon }> = [
  { value: "Light", label: "Light", icon: SunIcon },
  { value: "Dark", label: "Dark", icon: MoonIcon },
  { value: "System", label: "System", icon: MonitorIcon }
]

/**
 * The name shown for each language in the account menu.
 *
 * @category constants
 */
export const languageNames = {
  en: "English",
  es: "Español",
  [readerTags.mexicanSpanish]: "Español (México)",
  [readerTags.preview]: readerTags.preview
} satisfies Record<LocaleTag, string>
