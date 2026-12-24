/**
 * The MemberAccount part of an organization's departure.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { MemberAccount } from "./MemberAccount.aggregate.ts"

/**
 * Delete one account claim within one organization
 *
 * **Details**
 *
 * This internal rewrite acts on a single instance. Its caller must establish ownership before supplying the key.
 * The rewrite alone cannot discover related instances or remove rows from another store.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link MemberAccount} for the state reset by the deletion
 * @category models
 */
export class ForgetMemberAccount extends Domain.Rewrite(
  "ForgetMemberAccount",
  { of: MemberAccount, delete: true },
  $I.named("ForgetMemberAccount", { description: "Delete one account claim within one organization" })
) {
  /** Prove pairs Vitest and native module loads by tag. Its source loader does not read rewriteName. */
  static readonly tag = this.rewriteName
}
