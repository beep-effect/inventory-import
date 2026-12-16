/**
 * The account that released this username.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * The account that released this username
 *
 * @see {@link evolve} for how the name becomes available
 * @category models
 */
export class Event extends Domain.Event(
  "UsernameReleased",
  { userId: UserId },
  $I.named("UsernameReleased", { description: "The account that released this username" })
) {}

/**
 * Leave the released name without an owner.
 *
 * @see {@link Event} for the release that clears the owner
 * @category getters
 */
export const evolve = () => null
