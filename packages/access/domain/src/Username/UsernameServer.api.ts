/**
 * Private commands and reads for Better Auth's account settings and password sign-in.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Usernames } from "./Username.model.ts"

/**
 * The binding-only address used by the authentication service.
 *
 * @see {@link UsernameServerApi} for the operations registered at this address
 * @category constants
 */
export const usernameServerPath = "/username/server"

/**
 * Private ownership lookups and sign-in name changes for Better Auth
 *
 * @see {@link Usernames} for the decisions and queries behind the private API
 * @category models
 */
export class UsernameServerApi extends Domain.Api(
  "UsernameServerApi",
  {
    model: Usernames,
    commands: ["ClaimUsername", "ReplaceUsername"],
    queries: ["CurrentUsername", "UsernameOwner"],
    views: [],
    streams: []
  },
  $I.named("UsernameServerApi", { description: "Private ownership lookups and sign-in name changes for Better Auth" })
) {}
