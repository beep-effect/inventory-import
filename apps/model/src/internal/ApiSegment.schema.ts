/**
 * The two API segments a hosted model serves.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Which of a model's two APIs a path's second segment names. */
const ApiSegment = LiteralKit(["member", "server"]).annotate({
  description: "The member or server segment of a hosted model's address"
})

/** One segment selecting a hosted model's API. */
export type ApiSegment = typeof ApiSegment.Type

/** The segment when it names one of the hosted model's two APIs. */
export const apiSegmentOf: (input: unknown) => O.Option<ApiSegment> = S.decodeUnknownOption(ApiSegment)

export default ApiSegment
