/**
 * Read a cited excerpt and flag a changed digest.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { EvidenceReader } from "./EvidenceReader.port.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { proposalsOf, reviewer } from "./Reading.rules.ts"
import { EvidenceNotFound, NotPermitted } from "./WorkItem.rejection.ts"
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
      changed: S.Boolean.annotateKey({
        description: "Whether the cited content changed, when a cited digest exists."
      }).pipe(S.OptionFromOptionalKey),
      sentence: S.String.annotateKey({ description: "Change notice or excerpt." })
    }),
    middleware: [Session],
    rejects: [NotPermitted, EvidenceNotFound, StorageUnavailable],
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
      NotPermitted | EvidenceNotFound | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* reviewer
      const streams = yield* store.rows(actor.organizationId)
      const rows = proposalsOf(actor.organizationId)(streams)
      const row = A.findFirst(rows, (r) => r.proposal.item === input.item && r.proposal.proposalId === input.proposalId)
      if (O.isNone(row)) return yield* EvidenceNotFound.make({})
      const source = A.findFirst(row.value.proposal.support, (ref) => Eq.equals(ref.pointer, input.pointer))
      if (O.isNone(source)) return yield* EvidenceNotFound.make({})
      const found = yield* reader.open({ organizationId: actor.organizationId, pointer: input.pointer })
      if (O.isNone(found)) return yield* EvidenceNotFound.make({})
      const { digest, excerpt } = found.value
      const changed = O.map(source.value.digest, (cited) => digest !== cited)
      const sentence = O.match(changed, {
        onNone: () => "No cited digest to compare",
        onSome: (different) => (different ? "Changed since it was cited" : excerpt)
      })
      return { excerpt, changed, sentence }
    })
  })
)
