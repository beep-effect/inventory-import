/**
 * Every command an allowance decides, as one union told by its `_tag`: what the transition rules read to tell a call
 * taken from a day closed. The one thing not to break: a command added to the aggregate is added here, or no rule can
 * tell it apart.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

import { $I } from "../../internal/identity.ts"
import type { UtcDay } from "../Allowance.state.ts"
import * as CloseDay from "./CloseDay.command.ts"
import * as TakeCall from "./TakeCall.command.ts"

/**
 * A command an allowance decides: a call taken, or a day closed
 *
 * **Details**
 *
 * The cases are told by `_tag`, read with the union's `guards`.
 *
 * **Example** (Find the allowance a closing addresses)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as DateTime from "effect/DateTime"
 *
 * import { OrganizationId } from "@inventory/kernel/Ids"
 * import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
 * import * as CloseDay from "@inventory/usage-domain/Allowance/commands/CloseDay.command"
 *
 * const organizationId = OrganizationId.make("org_prairie")
 * const command = CloseDay.Command.make({ organizationId, day: DateTime.makeUnsafe("2026-12-01T00:00:00Z") })
 *
 * A.some(Allowance.definition.commands, (candidate) => candidate.tag === command._tag) // => true
 * Allowance.definition.keyOf?.(command) // => organizationId
 * ```
 *
 * @see {@link AllowanceCommand.Encoded} for the cases tagged `TakeCall` and `CloseDay`
 * @category models
 */
export const AllowanceCommand = S.Union([TakeCall.Command, CloseDay.Command]).pipe(
  $I.annotate("AllowanceCommand", { description: "A command an allowance decides: a call taken, or a day closed" }),
  S.toTaggedUnion("_tag")
)
export type AllowanceCommand = typeof AllowanceCommand.Type
export declare namespace AllowanceCommand {
  /**
   * The `AllowanceCommand` shape as it is encoded.
   *
   * @see {@link AllowanceCommand} for the schema that checks the cases tagged `TakeCall` and `CloseDay`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "TakeCall"
        readonly organizationId: OrganizationId.Encoded
        readonly purpose: ModelCallPurpose.Encoded
      }
    | { readonly _tag: "CloseDay"; readonly organizationId: OrganizationId.Encoded; readonly day: UtcDay.Encoded }
}
