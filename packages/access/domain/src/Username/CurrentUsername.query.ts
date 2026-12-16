/**
 * The account's current sign-in name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

/**
 * The account's current sign-in name
 *
 * @see {@link Username} for the sign-in name returned for a registered account
 * @category models
 */
export class CurrentUsername extends Domain.Query(
  "CurrentUsername",
  { input: { userId: UserId }, success: S.NullOr(Username) },
  $I.named("CurrentUsername", { description: "The account's current sign-in name" })
) {}
