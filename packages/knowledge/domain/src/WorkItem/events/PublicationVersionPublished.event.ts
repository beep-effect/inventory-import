/**
 * A signed claim became a publication revision.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../../internal/identity.ts"
import { evolveOpen, recorded, reviewOf } from "../Ruling.rules.ts"
import { Published, WorkItemState } from "../WorkItem.state.ts"
import { Version } from "../values/Version.value.ts"

/**
 * A signed claim became a publication revision.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "PublicationVersionPublished",
  {
    organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
    item: WorkItemRef.annotateKey({ description: "Published step." }),
    version: Version.annotateKey({ description: "Full version without private review notes." })
  },
  $I.named("PublicationVersionPublished", { description: "A signed claim became a publication revision." })
) {}

/**
 * Retain all previous revisions in publication order.
 *
 * @category combinators
 */
export const appendVersion = ({
  versions,
  version
}: {
  readonly versions: Published["versions"]
  readonly version: Version
}) => A.append(versions, version)

/**
 * Append the accepted version using the recorded event time.
 *
 * @category combinators
 */
export const evolve = evolveOpen<Event>(({ state, event, at }) => {
  const recordedAt = recorded(state)(at)
  const version = Version.make(Struct.assign(event.version, { recordedAt }))
  return Published.make({
    organizationId: event.organizationId,
    item: event.item,
    head: version.revision,
    ...reviewOf(state),
    challenges: state.challenges,
    lastRecordedAt: O.some(recordedAt),
    versions: WorkItemState.isAnyOf(["Published"])(state)
      ? appendVersion({ versions: state.versions, version })
      : [version]
  })
})
