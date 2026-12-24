/**
 * A separate ownership key for each instance. Recover access addresses from the events that first established ownership.
 * The host replays old histories on installation. A normal removal leaves the original address here.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OwnedAggregate, claimPartition, directoryKey, prefixedPartition } from "@inventory/kernel/OrganizationRecords"

import { Member } from "../Member/Member.aggregate.ts"
import { MemberAccount } from "../MemberAccount/MemberAccount.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"

class AccessAddressRecorded extends Domain.Event(
  "AccessAddressRecorded",
  {
    aggregate: OwnedAggregate.pipe(S.annotateKey({ description: "The source aggregate" })),
    instance: S.String.pipe(S.annotateKey({ description: "The exact source id" }))
  },
  $I.named("AccessAddressRecorded", { description: "An address retained for organization departure" })
) {}

/**
 * The access addresses of each organization
 *
 * **Details**
 *
 * Read only from the model host. The view emits addresses without duplicating the original payload.
 *
 * @category models
 */
export class AccessRecords extends Domain.View(
  "AccessRecords",
  {
    from: [Organization, Member, MemberAccount],
    key: S.String,
    state: S.Natural,
    initial: 0,
    evolve: {
      OrganizationFounded: (count) => count + 1,
      MemberJoined: (count) => count + 1,
      AccountClaimed: (count) => count + 1
    },
    keyOf: {
      OrganizationFounded: ({ source }) => directoryKey({ source, owner: source.id }),
      MemberJoined: ({ source, event }) =>
        directoryKey({ source, owner: prefixedPartition({ owner: event.organizationId, instance: source.id }) }),
      AccountClaimed: ({ source }) => directoryKey({ source, owner: claimPartition(source.id) })
    },
    events: [AccessAddressRecorded],
    emit: {
      OrganizationFounded: (_, { source }) =>
        AccessAddressRecorded.make({ aggregate: source.aggregate, instance: source.id }),
      MemberJoined: (_, { source }) => AccessAddressRecorded.make({ aggregate: source.aggregate, instance: source.id }),
      AccountClaimed: (_, { source }) =>
        AccessAddressRecorded.make({ aggregate: source.aggregate, instance: source.id })
    }
  },
  $I.named("AccessRecords", { description: "The access addresses of each organization" })
) {}
