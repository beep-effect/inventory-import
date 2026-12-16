/**
 * The one-time proof in a demo email. Only the fragment of the link and the redemption body carry it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A random 32-byte value in lowercase hex, redacted as soon as the browser or server reads it
 *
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
   * @category models
   */
  export type Encoded = string
}

/**
 * Paths relative to the site's Better Auth handler. A link alone opens a page. Only a deliberate POST spends it.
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
