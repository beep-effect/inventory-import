/**
 * The owning writer of an organization's People changes.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * The read that {@link PeopleFounding} provides to select the organization's People writer.
 *
 * @category services
 */
export interface PeopleFoundingShape {
  readonly founded: (organization: OrganizationId) => Effect.Effect<boolean, StorageUnavailable>
}

/**
 * Resolves whether an organization has moved its People writes to the model.
 *
 * @category services
 */
export class PeopleFounding extends Context.Service<PeopleFounding, PeopleFoundingShape>()($I.id("PeopleFounding")) {}
