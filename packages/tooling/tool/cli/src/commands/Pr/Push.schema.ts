/**
 * The GitHub push URL accepted by the repository's feature-branch command.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A credential-free SSH or HTTPS URL for this repository on GitHub.
 *
 * @category schemas
 */
export const PushUrl = S.String.check(
  S.isPattern(
    /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/github\.com\/)beep-effect\/inventory-import(?:\.git)?$/,
    {
      message: "Origin must push to beep-effect/inventory-import on GitHub."
    }
  )
).pipe($I.annotate("PushUrl", { description: "A GitHub push URL for beep-effect/inventory-import" }))

/** The decoded push URL. */
export type PushUrl = typeof PushUrl.Type

/** The spelling taken from Git's push URL list. */
export declare namespace PushUrl {
  export type Encoded = string
}
