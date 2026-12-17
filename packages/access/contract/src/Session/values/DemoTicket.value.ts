/**
 * The one-time proof in a demo email. Only the fragment of the link and the redemption body carry it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * One private, single-use proof from a demo email
 *
 * @see {@link DemoTicket.Encoded} for the proof carried in the email link’s fragment.
 * @category models
 */
export const DemoTicket = S.RedactedFromValue(S.String.check(S.isPattern(/^[0-9a-f]{64}$/)), {
  label: "DemoTicket"
}).pipe(
  $I.annotate("DemoTicket", { description: "One private, single-use proof from a demo email" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type DemoTicket = typeof DemoTicket.Type

export declare namespace DemoTicket {
  /**
   * The lowercase hex carried by a private link.
   *
   * @see {@link DemoTicket} for the schema that checks for 64 lowercase hexadecimal characters and redacts the proof.
   * @category models
   */
  export type Encoded = string
}

/**
 * Paths relative to the site's Better Auth handler. Opening a link displays a page.
 * Only a deliberate POST spends the {@link DemoTicket}.
 *
 * @category constants
 */
export const demoPaths = {
  fragment: "#demo=",
  redeem: "/demo/redeem",
  request: "/demo/request",
  issue: "/demo/issue",
  revoke: "/demo/revoke"
} as const
