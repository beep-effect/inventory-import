/**
 * The names of the hooks Claude Code runs after an edit, as `hook <name>` makes them, and what `hook edit` did to the
 * file it read. The one thing not to break: a name is also what another checkout's `Hook.command.ts` is searched for
 * (`Command.make("<name>"`) before its program is started, so a name is never written there any other way.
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
 * A hook after an edit: the one that formats the file and runs the three that refuse, the three that run laws and
 * refuse, and one that hints.
 *
 * @see {@link EditHook.Encoded} for the input alternatives including `"edit"` and `"defaults"`
 * @category models
 */
// literal-case: typed on the command line (`beep hook <name>`, by the agent hook settings)
export const EditHook = LiteralKit(["edit", "defaults", "shapes", "idioms", "schema-idiom"]).pipe(
  $I.annotate("EditHook", { description: "A hook Claude Code runs after an edit, by its command's name" })
)

export type EditHook = typeof EditHook.Type

export declare namespace EditHook {
  /**
   * `EditHook` encodes as `"edit"`, `"defaults"`, `"shapes"`, `"idioms"`, or `"schema-idiom"`.
   *
   * @see {@link EditHook} for the schema that distinguishes the cases including `"edit"` and `"defaults"`
   * @category models
   */
  export type Encoded = "edit" | "defaults" | "shapes" | "idioms" | "schema-idiom"
}

/**
 * A hook after an edit that runs laws on the file and refuses
 *
 * **Details**
 *
 * A hook after an edit that runs laws and refuses.
 *
 * @see {@link LawHook.Encoded} for the input alternatives including `"defaults"` and `"shapes"`
 * @category models
 */
// literal-case: typed on the command line (`beep hook <name>`, by the agent hook settings)
export const LawHook = LiteralKit(["defaults", "shapes", "idioms"]).pipe(
  $I.annotate("LawHook", { description: "A hook after an edit that runs laws on the file and refuses" })
)

export type LawHook = typeof LawHook.Type

export declare namespace LawHook {
  /**
   * `LawHook` encodes as `"defaults"`, `"shapes"`, or `"idioms"`.
   *
   * @see {@link LawHook} for the schema that distinguishes the cases including `"defaults"` and `"shapes"`
   * @category models
   */
  export type Encoded = "defaults" | "shapes" | "idioms"
}

/**
 * What hook edit did to the file it read
 *
 * **Details**
 *
 * `Written`: the formatted text differed and was written once. `Kept`: the formatted text is the text read, or oxfmt
 * failed, so nothing was written. `ChangedUnder`: the file changed after it was read, so nothing was written and the
 * laws are not asked. `Undecoded`: the file is not UTF-8, so it was neither formatted nor written.
 *
 * @see {@link EditWrite.Encoded} for the input alternatives including `"Written"` and `"Kept"`
 * @category models
 */
export const EditWrite = LiteralKit(["Written", "Kept", "ChangedUnder", "Undecoded"]).pipe(
  $I.annotate("EditWrite", { description: "What hook edit did to the file it read" })
)

export type EditWrite = typeof EditWrite.Type

export declare namespace EditWrite {
  /**
   * `EditWrite` encodes as `"Written"`, `"Kept"`, `"ChangedUnder"`, or `"Undecoded"`.
   *
   * @see {@link EditWrite} for the schema that distinguishes the cases including `"Written"` and `"Kept"`
   * @category models
   */
  export type Encoded = "Written" | "Kept" | "ChangedUnder" | "Undecoded"
}
