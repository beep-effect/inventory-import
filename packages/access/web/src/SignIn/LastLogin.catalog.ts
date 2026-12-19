/**
 * Wording for the last sign-in method on this browser.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const LastLoginLabel = LiteralKit(["LastUsed"]).pipe(
  $I.annotate("LastLoginLabel", { description: "The label fitted onto the browser's last-used sign-in control" })
)

/**
 * A {@link Book} of labels for the sign-in form that this browser last used successfully.
 *
 * @category constants
 */
export const lastLoginBook = {
  cases: LastLoginLabel,
  en: { LastUsed: "Last used" },
  es: {
    LastUsed: modelEntry({
      text: "Último uso",
      sourceHash: "830ec7f812f9d862250b61add10f9a078de67a3282dd9e94f60d64cec58eefec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof LastLoginLabel>
