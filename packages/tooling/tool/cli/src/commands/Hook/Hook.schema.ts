/**
 * The names of the hooks Claude Code runs after an edit, as `hook <name>` makes them. The one thing not to break: a
 * name is also what another checkout's `Hook.command.ts` is searched for (`Command.make("<name>"`) before its program
 * is started, so a name is never written there any other way.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A hook Claude Code runs after an edit, by its command's name
 *
 * **Details**
 *
 * A hook after an edit: three that run laws and refuse, and one that hints.
 *
 * @category models
 */
// literal-case: typed on the command line (`beep hook <name>`, by the agent hook settings)
export const EditHook = LiteralKit(["defaults", "shapes", "idioms", "schema-idiom"]).pipe(
  $I.annotate("EditHook", { description: "A hook Claude Code runs after an edit, by its command's name" })
)

export type EditHook = typeof EditHook.Type

/** The encoded value of `EditHook`, written out. */
export declare namespace EditHook {
  /**
   * The encoded form accepted by the `EditHook` schema.
   *
   * @category models
   */
  export type Encoded = "defaults" | "shapes" | "idioms" | "schema-idiom"
}

/**
 * A hook after an edit that runs laws on the file and refuses
 *
 * **Details**
 *
 * A hook after an edit that runs laws and refuses.
 *
 * @category models
 */
// literal-case: typed on the command line (`beep hook <name>`, by the agent hook settings)
export const LawHook = LiteralKit(["defaults", "shapes", "idioms"]).pipe(
  $I.annotate("LawHook", { description: "A hook after an edit that runs laws on the file and refuses" })
)

export type LawHook = typeof LawHook.Type

/** The encoded value of `LawHook`, written out. */
export declare namespace LawHook {
  /**
   * The encoded form accepted by the `LawHook` schema.
   *
   * @category models
   */
  export type Encoded = "defaults" | "shapes" | "idioms"
}
