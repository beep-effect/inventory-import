/**
 * The two API segments a hosted model serves.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Which of a model's two APIs a path's second segment names. */
export const ApiSegment = LiteralKit(["member", "server"]).annotate({
  description: "The member or server segment of a hosted model's address"
})

/** One segment selecting a hosted model's API. */
export type ApiSegment = typeof ApiSegment.Type

/** An API segment on the wire. */
export declare namespace ApiSegment {
  export type Encoded = "member" | "server"
}
