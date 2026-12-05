/**
 * A switch of organization under way in this tab, from the person's press until the session has answered for the
 * organization they chose (Benjamin, 2026-12-01, "switching organization locks until the session answers").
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
 * Where a switch is: the organization left still ending its work (`ending`: an upload's last request goes as its
 * member), Better Auth asked (`asked`), or Better Auth answered and the session asked again (`answered`).
 *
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
   * @category models
   */
  export type Encoded = "Ending" | "Asked" | "Answered"
}

/**
 * A switch of organization under way in this tab.
 *
 * **Details**
 *
 * A switch of organization under way: the press that owns it, where it goes, and how far it is.
 *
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
   * The switch attempt, destination organization, and phase recorded for this tab.
   *
   * @category models
   */
  export interface Encoded {
    readonly attempt: string
    readonly to: string
    readonly step: SwitchStep.Encoded
  }
}
