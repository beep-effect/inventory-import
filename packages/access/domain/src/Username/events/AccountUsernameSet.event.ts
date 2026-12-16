/**
 * The account now signs in with this name.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"

import { $I } from "../../internal/identity.ts"

/**
 * The account now signs in with this name
 *
 * @see {@link evolve} for how the account takes its new sign-in name
 * @category models
 */
export class Event extends Domain.Event(
  "AccountUsernameSet",
  { username: Username },
  $I.named("AccountUsernameSet", { description: "The account now signs in with this name" })
) {}

/**
 * Read the new sign-in name from the account event.
 *
 * @category getters
 */
export const evolve = (event: Event) => event.username
