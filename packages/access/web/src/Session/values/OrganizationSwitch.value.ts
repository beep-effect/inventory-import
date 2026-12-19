/**
 * {@link OrganizationSwitch} records this tab's destination and {@link SwitchStep} from the person's selection
 * until the session confirms the chosen organization.
 *
 * **Details**
 *
 * decision: 2026-12-01-switching-organization-locks-until-the-session-answers
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where a switch of organization is, from the press to the session
 *
 * **Details**
 *
 * The phase of {@link OrganizationSwitch}: the organization left still ending its work (`ending`: an upload's last request goes as its
 * member), Better Auth asked (`asked`), or Better Auth answered and the session asked again (`answered`).
 *
 * @see {@link SwitchStep.Encoded} for the three phase names recorded during a switch
 * @category models
 */
export const SwitchStep = LiteralKit(["Ending", "Asked", "Answered"]).pipe(
  $I.annotate("SwitchStep", { description: "Where a switch of organization is, from the press to the session" })
)

export type SwitchStep = typeof SwitchStep.Type

export declare namespace SwitchStep {
  /**
   * The saved phase of a switch, from ending work in the old organization to receiving an answer.
   *
   * @see {@link SwitchStep} for the schema that recognizes a switch phase
   * @category models
   */
  export type Encoded = "Ending" | "Asked" | "Answered"
}

/**
 * A switch of organization under way in this tab.
 *
 * **Details**
 *
 * A switch of organization under way: the press that owns it, where it goes, and its current {@link SwitchStep}.
 *
 * @see {@link OrganizationSwitch.Encoded} for the attempt ID, destination and phase kept by the tab
 * @category models
 */
export class OrganizationSwitch extends S.Opaque<OrganizationSwitch, { readonly brand: unique symbol }>()(
  S.Struct({
    attempt: S.String.pipe(
      S.annotateKey({ description: "The press that owns this switch; only it ends the switch on a refusal" })
    ),
    to: S.String.pipe(S.annotateKey({ description: "The organization the person chose" })),
    step: SwitchStep.pipe(S.annotateKey({ description: "How far the switch is" }))
  }).pipe($I.annotate("OrganizationSwitch", { description: "A switch of organization under way in this tab." }))
) {}

export declare namespace OrganizationSwitch {
  /**
   * The switch attempt, destination organization, and {@link SwitchStep.Encoded} recorded for this tab.
   *
   * @see {@link OrganizationSwitch} for the schema that decodes an in-progress organization switch
   * @category models
   */
  export interface Encoded {
    readonly attempt: string
    readonly to: string
    readonly step: SwitchStep.Encoded
  }
}
