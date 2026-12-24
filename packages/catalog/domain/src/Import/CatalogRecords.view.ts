/**
 * A separate ownership key for each instance. Recover catalog addresses from the events that first established ownership.
 * The host replays old histories on installation. A normal removal leaves the original address here.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

import {
  OwnedAggregate,
  directoryKey,
  prefixedPartition,
  recordPartition,
  unknownOwner
} from "@inventory/kernel/OrganizationRecords"

import { Group } from "../Group/Group.aggregate.ts"
import { Item } from "../Item/Item.aggregate.ts"
import { Row } from "../Row/Row.aggregate.ts"
import { Upload } from "../Upload/Upload.aggregate.ts"
import { $I } from "../internal/identity.ts"
import { Import } from "./Import.aggregate.ts"

class CatalogAddressRecorded extends Domain.Event(
  "CatalogAddressRecorded",
  {
    aggregate: OwnedAggregate.pipe(S.annotateKey({ description: "The source aggregate" })),
    instance: S.String.pipe(S.annotateKey({ description: "The exact source id" }))
  },
  $I.named("CatalogAddressRecorded", { description: "An address retained for organization departure" })
) {}

/**
 * The catalog addresses of each organization
 *
 * **Details**
 *
 * Read only from the model host. The view emits addresses without duplicating the original payload.
 *
 * @category models
 */
export class CatalogRecords extends Domain.View(
  "CatalogRecords",
  {
    from: [Import, Group, Row, Item, Upload],
    key: S.String,
    state: S.Natural,
    initial: 0,
    evolve: {
      ImportStaged: (count) => count + 1,
      GroupDecided: (count) => count + 1,
      RowDecided: (count) => count + 1,
      ItemCreated: (count) => count + 1,
      UploadBegun: (count) => count + 1
    },
    keyOf: {
      ImportStaged: ({ event, source }) => directoryKey({ source, owner: recordPartition(event.organizationId) }),
      GroupDecided: ({ event, source }) =>
        directoryKey({
          source,
          owner: Str.startsWith(source.id, `${event.importId}/`) ? recordPartition(event.organizationId) : unknownOwner
        }),
      RowDecided: ({ event, source }) =>
        directoryKey({
          source,
          owner: Str.startsWith(source.id, `${event.importId}/`) ? recordPartition(event.organizationId) : unknownOwner
        }),
      ItemCreated: ({ event, source }) =>
        directoryKey({ source, owner: prefixedPartition({ owner: event.organizationId, instance: source.id }) }),
      UploadBegun: ({ event, source }) => directoryKey({ source, owner: recordPartition(event.organizationId) })
    },
    events: [CatalogAddressRecorded],
    emit: {
      ImportStaged: (_, { source }) =>
        CatalogAddressRecorded.make({ aggregate: source.aggregate, instance: source.id }),
      GroupDecided: (_, { source }) =>
        CatalogAddressRecorded.make({ aggregate: source.aggregate, instance: source.id }),
      RowDecided: (_, { source }) => CatalogAddressRecorded.make({ aggregate: source.aggregate, instance: source.id }),
      ItemCreated: (_, { source }) => CatalogAddressRecorded.make({ aggregate: source.aggregate, instance: source.id }),
      UploadBegun: (_, { source }) => CatalogAddressRecorded.make({ aggregate: source.aggregate, instance: source.id })
    }
  },
  $I.named("CatalogRecords", { description: "The catalog addresses of each organization" })
) {}
