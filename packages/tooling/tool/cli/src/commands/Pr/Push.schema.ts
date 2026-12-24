/**
 * The GitHub push URL accepted by the repository's feature-branch command.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A GitHub push URL for beep-effect/inventory-import
 *
 * @see {@link PushUrl.Encoded} for the push url supplied as a string
 * @category models
 */
export const PushUrl = S.String.check(
  S.isPattern(
    /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/github\.com\/)beep-effect\/inventory-import(?:\.git)?$/,
    {
      message: "Origin must push to beep-effect/inventory-import on GitHub."
    }
  )
).pipe(
  $I.annotate("PushUrl", { description: "A GitHub push URL for beep-effect/inventory-import" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type PushUrl = typeof PushUrl.Type

export declare namespace PushUrl {
  /**
   * The URL spelling taken from Git's push URL list.
   *
   * @see {@link PushUrl} for the schema that checks the push url supplied as a string
   * @category models
   */
  export type Encoded = string
}
