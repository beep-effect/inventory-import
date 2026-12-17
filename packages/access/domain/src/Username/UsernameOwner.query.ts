/**
 * The account that can use this username for sign-in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

/**
 * The account that can use this username for sign-in
 *
 * @see {@link Username} for the lowercase sign-in name this query looks up
 * @see {@link UserId} for the stable identifier returned for a claimed name
 * @category models
 */
export class UsernameOwner extends Domain.Query(
  "UsernameOwner",
  { input: { username: Username }, success: S.NullOr(UserId) },
  $I.named("UsernameOwner", { description: "The account that can use this username for sign-in" })
) {}
