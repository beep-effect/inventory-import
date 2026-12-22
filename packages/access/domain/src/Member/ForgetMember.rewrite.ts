/**
 * The Member part of an organization's departure.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Member } from "./Member.aggregate.ts"

/**
 * Delete one membership, including its changes of role and removal
 *
 * **Details**
 *
 * This internal rewrite acts on a single instance. Its caller must establish ownership before supplying the key.
 * The rewrite alone cannot discover related instances or remove rows from another store.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link Member} for the state reset by the deletion
 * @category models
 */
export class ForgetMember extends Domain.Rewrite(
  "ForgetMember",
  { of: Member, delete: true },
  $I.named("ForgetMember", { description: "Delete one membership, including its changes of role and removal" })
) {
  /** Prove pairs Vitest and native module loads by tag. Its source loader does not read rewriteName. */
  static readonly tag = this.rewriteName
}
