/**
 * The names of the hooks Claude Code runs after an edit, as `hook <name>` makes them. The one thing not to break: a
 * name is also what another checkout's `Hook.command.ts` is searched for (`Command.make("<name>"`) before its program
 * is started, so a name is never written there any other way.
 *
 * @packageDocumentation
 */

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Hook/Hook.schema")

/**
 * A hook after an edit: three that run laws and refuse, and one that hints.
 *
 * @category schemas
 */
// literal-case: typed on the command line (`beep hook <name>`, by the agent hook settings)
export const EditHook = LiteralKit(["defaults", "shapes", "idioms", "schema-idiom"]).pipe(
  $I.annoteSchema("EditHook", { description: "A hook Claude Code runs after an edit, by its command's name" })
)

/** The decoded value of `EditHook`. */
export type EditHook = typeof EditHook.Type

/** The encoded value of `EditHook`, written out. */
export declare namespace EditHook {
  export type Encoded = "defaults" | "shapes" | "idioms" | "schema-idiom"
}

/**
 * A hook after an edit that runs laws and refuses.
 *
 * @category schemas
 */
// literal-case: typed on the command line (`beep hook <name>`, by the agent hook settings)
export const LawHook = LiteralKit(["defaults", "shapes", "idioms"]).pipe(
  $I.annoteSchema("LawHook", { description: "A hook after an edit that runs laws on the file and refuses" })
)

/** The decoded value of `LawHook`. */
export type LawHook = typeof LawHook.Type

/** The encoded value of `LawHook`, written out. */
export declare namespace LawHook {
  export type Encoded = "defaults" | "shapes" | "idioms"
}
