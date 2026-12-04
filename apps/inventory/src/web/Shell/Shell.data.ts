/**
 * The workspace pages and menu choices.
 *
 * @packageDocumentation
 */

import type { LucideIcon } from "lucide-react"
import { HistoryIcon, MonitorIcon, MoonIcon, SunIcon, TableIcon, UploadIcon, UsersIcon } from "lucide-react"

import { LocaleTag, readerTags } from "@beep/locale/LocaleTag"

import type { Theme } from "@inventory/ui/Theme.atoms"

import type { AppPath } from "./values/AppPath.value.ts"

/**
 * A page the sidebar links to. `path` is its address; `icon` is all that shows when the sidebar is collapsed.
 *
 * @category models
 */
export type AppPage = { readonly path: AppPath; readonly label: string; readonly icon: LucideIcon }

/**
 * The app's pages, in the order the sidebar lists them.
 *
 * @category constants
 */
export const appPages: ReadonlyArray<AppPage> = [
  { path: "/", label: "Import", icon: UploadIcon },
  { path: "/items", label: "Items", icon: TableIcon },
  { path: "/activity", label: "Activity", icon: HistoryIcon },
  { path: "/people", label: "People", icon: UsersIcon }
]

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
