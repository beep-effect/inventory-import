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
 * @category models
 */
export class UsernameClaimed extends Domain.Event(
  "UsernameClaimed",
  { userId: UserId },
  $I.named("UsernameClaimed", { description: "The account that acquired this username" })
) {}
