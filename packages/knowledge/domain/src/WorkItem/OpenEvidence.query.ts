/**
 * Read a cited excerpt and flag a changed digest.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { EvidenceReader } from "./EvidenceReader.port.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { reviewer } from "./Reading.rules.ts"
import { NotPermitted, EvidenceNotFound } from "./WorkItem.rejection.ts"
import { Proposal } from "./values/Proposal.value.ts"

/**
 * Read a cited excerpt and flag a changed digest.
 *
 * @category models
 */
export class OpenEvidence extends Domain.Query(
  "OpenEvidence",
  {
    input: {
      item: Proposal.fields.item,
      proposalId: Proposal.fields.proposalId,
      pointer: Pointer.annotateKey({ description: "Cited source location." })
    },
    success: S.Struct({
      excerpt: S.String.annotateKey({ description: "Current source excerpt." }),
      changed: S.Boolean.annotateKey({ description: "Whether the cited content changed." }),
      sentence: S.String.annotateKey({ description: "Change notice or excerpt." })
    }),
    middleware: [Session],
    rejects: [NotPermitted, EvidenceNotFound],
    waitsFor: [ProposalRowsProjection]
  },
  $I.named("OpenEvidence", { description: "Read a cited excerpt and flag a changed digest." })
) {}

/**
 * Serve OpenEvidence under the authenticated session.
 *
 * @category layers
 */
export const OpenEvidenceLive = OpenEvidence.toLayer(
  Effect.gen(function* () {
    const store = yield* ProposalRows
    const reader = yield* EvidenceReader
    return Effect.fn("OpenEvidence.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof OpenEvidence>,
      NotPermitted | EvidenceNotFound,
      CurrentActor
    > {
      const actor = yield* reviewer
      const streams = yield* store.rows
      const rows = A.flatMap(
        A.filter(streams, (s) => s.organizationId === actor.organizationId),
        (s) => O.toArray(HashMap.get(s.proposals, input.proposalId))
      )
      const source = A.findFirst(
        A.flatMap(
          A.filter(rows, (r) => r.proposal.item === input.item),
          (r) => r.proposal.support
        ),
        (ref) => Eq.equals(ref.pointer, input.pointer)
      )
      if (O.isNone(source)) return yield* EvidenceNotFound.make({})
      const found = yield* reader.open({ organizationId: actor.organizationId, pointer: input.pointer })
      if (O.isNone(found)) return yield* EvidenceNotFound.make({})
      const { digest, excerpt } = found.value
      const changed = O.exists(source.value.digest, (cited) => digest !== cited)
      return { excerpt, changed, sentence: changed ? "Changed since it was cited" : excerpt }
    })
  })
)
