/**
 * The private projection of a merged pull request used by the session-to-merge reader.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepositoryName } from "./Common.schema.ts"
import { CommitId } from "./Outcome.schema.ts"
import { SessionKey } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Private evidence from an observed merged pull request
 *
 * @category models
 */
export class PullEvidence extends S.Opaque<PullEvidence, { readonly brand: unique symbol }>()(
  S.Struct({
    merge: CommitId.pipe(S.annotateKey({ description: "Merged commit reported by the forge" })),
    headRepository: RepositoryName.pipe(
      S.annotateKey({ description: "Head repository when retained" }),
      S.OptionFromOptionalKey
    ),
    headBranch: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Head branch when retained" }),
      S.OptionFromOptionalKey
    ),
    claims: S.Array(SessionKey).pipe(S.annotateKey({ description: "Sessions claimed as openers by the footer" }))
  }).pipe($I.annotate("PullEvidence", { description: "Private evidence from an observed merged pull request" }))
) {
  static readonly decodeEffect = S.decodeEffect(PullEvidence)

  static readonly Collection = S.Array(PullEvidence).pipe(
    withStatics((collection) => ({
      FromJson: S.fromJsonString(collection).pipe(
        withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
      )
    }))
  )
}

export declare namespace PullEvidence {
  /**
   * The serialized merge identifier, optional head reference and opener claims.
   *
   * @category models
   */
  export interface Encoded {
    readonly merge: string
    readonly headRepository?: string
    readonly headBranch?: string
    readonly claims: ReadonlyArray<SessionKey.Encoded>
  }
}
