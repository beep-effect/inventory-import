/**
 * A signed claim became a publication revision.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../../internal/identity.ts"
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
