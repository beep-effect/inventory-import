/**
 * A separate ownership key for each instance. Recover knowledge addresses from the events that first established ownership.
 * The host replays old histories on installation. A normal removal leaves the original address here.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OwnedAggregate, directoryKey, prefixedPartition } from "@inventory/kernel/OrganizationRecords"

import { $I } from "../internal/identity.ts"
import { WorkItem } from "./WorkItem.aggregate.ts"

class KnowledgeAddressRecorded extends Domain.Event(
  "KnowledgeAddressRecorded",
  {
    aggregate: OwnedAggregate.pipe(S.annotateKey({ description: "The source aggregate" })),
    instance: S.String.pipe(S.annotateKey({ description: "The exact source id" }))
  },
  $I.named("KnowledgeAddressRecorded", { description: "An address retained for organization departure" })
) {}

/**
 * The knowledge addresses of each organization
 *
 * **Details**
 *
 * Read only from the model host. The view emits addresses without duplicating the original payload.
 *
 * @category models
 */
export class KnowledgeRecords extends Domain.View(
  "KnowledgeRecords",
  {
    from: [WorkItem],
    key: S.String,
    state: S.Natural,
    initial: 0,
    evolve: {
      ProposalSubmitted: (count) => count + 1
    },
    keyOf: {
      ProposalSubmitted: ({ event, source }) =>
        directoryKey({ source, owner: prefixedPartition({ owner: event.organizationId, instance: source.id }) })
    },
    events: [KnowledgeAddressRecorded],
    emit: {
      ProposalSubmitted: (_, { source }) =>
        KnowledgeAddressRecorded.make({ aggregate: source.aggregate, instance: source.id })
    }
  },
  $I.named("KnowledgeRecords", { description: "The knowledge addresses of each organization" })
) {}
