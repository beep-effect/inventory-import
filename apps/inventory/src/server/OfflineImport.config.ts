/**
 * The one setting that offers importing a file without a connection. The site's Worker reads it as `OFFLINE_IMPORT`.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * Whether the site offers importing a file without a connection
 *
 * **Gotchas**
 *
 * Switched off it stops new preparations and new files only. A browser prepared earlier can still open, send or discard
 * the file it holds.
 *
 * @see {@link OfflineImportSetting.Encoded} for the two values
 * @category models
 */
// literal-case: the words an operator writes by hand in the site's settings, as `.dev.vars.example` gives them
export const OfflineImportSetting = LiteralKit(["off", "on"]).pipe(
  $I.annotate("OfflineImportSetting", {
    description: "Whether the site offers importing a file without a connection"
  }),
  withStatics((schema) => {
    const decode = S.decodeUnknownOption(schema)
    // An absent or mistyped setting is off: the offer is only ever made on purpose.
    return { isOn: (setting: unknown): boolean => O.contains(decode(setting), schema.Enum.on) }
  })
)

export type OfflineImportSetting = typeof OfflineImportSetting.Type
export declare namespace OfflineImportSetting {
  /**
   * The setting as the Worker's environment holds it.
   *
   * @see {@link OfflineImportSetting} for how an absent value is read
   * @category models
   */
  export type Encoded = "off" | "on"
}
