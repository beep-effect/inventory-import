/**
 * The strength hints shown as a member types a new password.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * What the password strength hint says
 *
 * @see {@link PasswordStrengthCopy.Encoded} for the password strength hints
 * @category models
 */
export const PasswordStrengthCopy = LiteralKit(["Weak", "Fair", "Good", "Strong"]).pipe(
  $I.annotate("PasswordStrengthCopy", { description: "What the password strength hint says" })
)
export type PasswordStrengthCopy = typeof PasswordStrengthCopy.Type
export declare namespace PasswordStrengthCopy {
  /**
   * The password strength hints.
   *
   * @see {@link PasswordStrengthCopy} for the schema that checks the password strength hints
   * @category models
   */
  export type Encoded = "Weak" | "Fair" | "Good" | "Strong"
}

/** Strength advice for each {@link PasswordStrengthCopy} rating in the reader's language.
 * @category constants
 */
export const passwordStrengthBook = {
  cases: PasswordStrengthCopy,
  en: {
    Weak: "Password strength: Weak",
    Fair: "Password strength: Fair",
    Good: "Password strength: Good",
    Strong: "Password strength: Strong"
  },
  es: {
    Weak: modelEntry({
      text: "Seguridad de la contraseña: débil",
      sourceHash: "9172e1b69d667888df6bdd6b3fb26256dbaa649c8071d5f4254239ac7d83ba23",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Fair: modelEntry({
      text: "Regular",
      sourceHash: "eb4dab346ae19158dabe2cddc65b4ebd2f135e751962d20a60304935b96d2ac8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Good: modelEntry({
      text: "Buena",
      sourceHash: "13e76036a9d3f7c1063d5f360faba0fc1867599ef8b19b02a90f3951c2393eb4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Strong: modelEntry({
      text: "Fuerte",
      sourceHash: "d060594875358a09bc66769bcbed6250d16cf7eb17dd79676c941b8998f5f19c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof PasswordStrengthCopy>
