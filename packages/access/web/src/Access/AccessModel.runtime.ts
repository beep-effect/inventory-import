/**
 * People and Activity use the same member client for one-shot calls to the access model.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { makeModelAtoms } from "@inventory/client/Model.runtime"

/**
 * Reads and commands for the signed-in member, with the receipt tracking shared by both pages.
 *
 * @category constants
 */
export const accessModel = makeModelAtoms(AccessMemberApi.Client, {
  liveClient: () => AccessMemberApi.Client.pipe(Layer.effect(AccessMemberApi.Client))
})
