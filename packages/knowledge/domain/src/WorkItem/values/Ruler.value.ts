/**
 * Identity and authority presented for a ruling.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../../internal/identity.ts"
import { Signed } from "./Signed.value.ts"

/**
 * Identity and authority presented for a ruling.
 *
 * @see {@link Ruler.Encoded} for the member, role and optional signing details.
 * @category models
 */
export class Ruler extends S.Opaque<Ruler, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.annotateKey({ description: "Member making the ruling." }),
    role: Role.annotateKey({ description: "Organization role." }),
    agent: AgentRun.annotateKey({ description: "Agent context when delegated." }).pipe(S.OptionFromOptionalKey),
    signed: Signed.annotateKey({ description: "Verified assertion when present." }).pipe(S.OptionFromOptionalKey)
  }).pipe($I.annotate("Ruler", { description: "Identity and authority presented for a ruling." }))
) {}
export declare namespace Ruler {
  /**
   * The encoded form of Ruler.
   *
   * @see {@link Ruler} for checking the ruling member and any signature details.
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
    readonly agent?: AgentRun.Encoded
    readonly signed?: Signed.Encoded
  }
}
