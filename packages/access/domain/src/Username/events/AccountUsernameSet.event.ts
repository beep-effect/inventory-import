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
 * @category models
 */
export class AccountUsernameSet extends Domain.Event(
  "AccountUsernameSet",
  { username: Username },
  $I.named("AccountUsernameSet", { description: "The account now signs in with this name" })
) {}
