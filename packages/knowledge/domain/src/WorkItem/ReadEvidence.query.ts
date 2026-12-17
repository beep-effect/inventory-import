/**
 * Open a pointer a checked caller is about to cite, in that caller's organization.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"

import { $I } from "../internal/identity.ts"
import { EvidenceReader } from "./EvidenceReader.port.ts"
import { EvidenceNotFound } from "./WorkItem.rejection.ts"

/**
 * Open a pointer a checked caller is about to cite, in that caller's organization.
 *
 * **When to use**
 *
 * Only from the server Api: the site's Propose route opens every cited pointer before it sends a claim, with the
 * organization of the caller it checked, and labels the claim's authorship from the author this read answers.
 *
 * **Details**
 *
 * The read declares no session: no page reaches the server Api, and the organization is the one the site checked.
 * A pointer the source does not hold is refused `EvidenceNotFound`; a source that could not be reached fails
 * `StorageUnavailable`, so an unreachable source is never read as a missing one.
 *
 * @category models
 */
export class ReadEvidence extends Domain.Query(
  "ReadEvidence",
  {
    input: {
      organizationId: OrganizationId.annotateKey({ description: "Organization of the checked caller." }),
      pointer: Pointer.annotateKey({ description: "Source location to open." })
    },
    success: S.Struct({
      excerpt: S.String.annotateKey({ description: "Current source excerpt." }),
      digest: Digest.annotateKey({ description: "Digest of the current contents." }),
      author: S.String.annotateKey({ description: "Session that wrote the source, when it says." }).pipe(
        S.OptionFromOptionalKey
      )
    }),
    rejects: [EvidenceNotFound, StorageUnavailable]
  },
  $I.named("ReadEvidence", {
    description: "Open a pointer a checked caller is about to cite, in that caller's organization."
  })
) {}

/**
 * Serve ReadEvidence on the host's `EvidenceReader`.
 *
 * @category layers
 */
export const ReadEvidenceLive = ReadEvidence.toLayer(
  Effect.gen(function* () {
    const reader = yield* EvidenceReader
    return Effect.fn("ReadEvidence.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof ReadEvidence>,
      EvidenceNotFound | StorageUnavailable
    > {
      const found = yield* reader.open({ organizationId: input.organizationId, pointer: input.pointer })
      if (O.isNone(found)) return yield* EvidenceNotFound.make({})
      return { excerpt: found.value.excerpt, digest: found.value.digest, author: found.value.author }
    })
  })
)
