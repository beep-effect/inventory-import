/**
 * The union a review command's caller checks a failure against: every rejection the command declares.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

/**
 * The rejections a command declares as one union, with `is` to tell whether a failure is one of them.
 *
 * @category constructors
 */
export const rejectionUnion = <const Rejects extends ReadonlyArray<S.Top>>(rejects: Rejects) =>
  S.Union(rejects).pipe(withStatics((schema) => ({ is: S.is(schema) })))
