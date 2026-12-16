/**
 * The account that acquired this username.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * The account that acquired this username
 *
 * @see {@link evolve} for how the account becomes the owner
 * @category models
 */
export class Event extends Domain.Event(
  "UsernameClaimed",
  { userId: UserId },
  $I.named("UsernameClaimed", { description: "The account that acquired this username" })
) {}

/**
 * Read the new owner from the {@link Event} that claims the name.
 *
 * @category getters
 */
export const evolve = (event: Event) => event.userId
