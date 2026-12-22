/**
 * The identity segment grammar used by the registry minter.
 *
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

const SegmentCheck = S.makeFilterGroup(
  [
    S.makeFilter((segment: string) => (Str.isNonEmpty(segment) ? undefined : "Identity segments cannot be empty."), {
      description: "Identity segments are non-empty."
    }),
    S.makeFilter(
      (segment: string) =>
        !pipe(segment, Str.startsWith("/")) ? undefined : 'Identity segments cannot start with "/".',
      {
        description: 'Identity segments do not start with "/".'
      }
    ),
    S.makeFilter(
      (segment: string) => (!pipe(segment, Str.endsWith("/")) ? undefined : 'Identity segments cannot end with "/".'),
      {
        description: 'Identity segments do not end with "/".'
      }
    )
  ],
  {
    title: "Identity Segment",
    description: "Identity segments are non-empty and do not start or end with a slash."
  }
)

/**
 * Identity segment: non-empty, with no leading or trailing slash.
 *
 * **Example** (Validate an identity segment)
 *
 * ```ts
 * import { SegmentSchema } from "./segment.ts"
 *
 * SegmentSchema.is("sha256-abc") // => true
 * SegmentSchema.is("/bad") // => false
 * ```
 *
 * @see {@link SegmentSchema.Encoded} for the segment schema supplied as a string
 * @category models
 */
export const SegmentSchema = S.String.check(SegmentCheck).pipe(
  $I.annotate("SegmentSchema", {
    description: "Identity segment: non-empty, with no leading or trailing slash."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type SegmentSchema = typeof SegmentSchema.Type

export declare namespace SegmentSchema {
  /**
   * Wire shape of a {@link SegmentSchema}.
   *
   * @see {@link SegmentSchema} for the schema that checks the segment schema supplied as a string
   * @category models
   */
  export type Encoded = string
}
