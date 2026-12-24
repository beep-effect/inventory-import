/**
 * The last event on an organization. Its envelope supplies the time. The final rewrite deletes it too.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import type * as OrganizationState from "../Organization.state.ts"

/**
 * An operator recorded that the organization left
 *
 * **Details**
 *
 * The operator confirmed departure after the host excluded writers.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "OrganizationLeft",
  { by: UserId.pipe(S.annotateKey({ description: "The operator who confirmed departure" })) },
  $I.named("OrganizationLeft", { description: "An operator recorded that the organization left" })
) {}

/**
 * Keep the membership counts intact until their histories have been erased together.
 *
 * @category combinators
 */
export const evolve = (state: OrganizationState.State): OrganizationState.State => state
