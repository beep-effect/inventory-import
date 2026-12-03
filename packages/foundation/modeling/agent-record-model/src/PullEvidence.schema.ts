/**
 * The private projection of a merged pull request used by the session-to-merge reader.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RepositoryName } from "./Common.schema.ts"
import { CommitId } from "./Outcome.schema.ts"
import { SessionKey } from "./Witness.schema.ts"
import { $AgentRecordModelId } from "./internal/identity.ts"

const $I = $AgentRecordModelId.create("PullEvidence")

/** Head branch identity and the opener claims recovered from the versioned public footer. */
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
  }).pipe($I.annoteSchema("PullEvidence", { description: "Private evidence from an observed merged pull request" }))
) {}

/** Encoded evidence supplied to the session join. */
export declare namespace PullEvidence {
  export interface Encoded {
    readonly merge: string
    readonly headRepository?: string
    readonly headBranch?: string
    readonly claims: ReadonlyArray<SessionKey.Encoded>
  }
}
