/**
 * A separate ownership key for each instance. Recover usage addresses from the events that first established ownership.
 * The host replays old histories on installation. A normal removal leaves the original address here.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OwnedAggregate, directoryKey, unknownOwner } from "@inventory/kernel/OrganizationRecords"

import { $I } from "../internal/identity.ts"
import { Allowance } from "./Allowance.aggregate.ts"

class UsageAddressRecorded extends Domain.Event(
  "UsageAddressRecorded",
  {
    aggregate: OwnedAggregate.pipe(S.annotateKey({ description: "The source aggregate" })),
    instance: S.String.pipe(S.annotateKey({ description: "The exact source id" }))
  },
  $I.named("UsageAddressRecorded", { description: "An address retained for organization departure" })
) {}

/**
 * The usage addresses of each organization
 *
 * **Details**
 *
 * Read only from the model host. The view emits addresses without duplicating the original payload.
 *
 * @category models
 */
export class UsageRecords extends Domain.View(
  "UsageRecords",
  {
    from: [Allowance],
    key: S.String,
    state: S.Natural,
    initial: 0,
    evolve: {
      CallTaken: (count) => count + 1
    },
    keyOf: {
      CallTaken: ({ event, source }) =>
        directoryKey({ source, owner: event.organizationId === source.id ? source.id : unknownOwner })
    },
    events: [UsageAddressRecorded],
    emit: {
      CallTaken: (_, { source }) => UsageAddressRecorded.make({ aggregate: source.aggregate, instance: source.id })
    }
  },
  $I.named("UsageRecords", { description: "The usage addresses of each organization" })
) {}
