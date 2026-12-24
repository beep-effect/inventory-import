/**
 * The Organization part of an organization's departure.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Organization } from "./Organization.aggregate.ts"

/**
 * Delete the founding and administrator count of one organization
 *
 * **Details**
 *
 * This internal rewrite acts on a single instance. Its caller must establish ownership before supplying the key.
 * The rewrite alone cannot discover related instances or remove rows from another store.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link Organization} for the state reset by the deletion
 * @category models
 */
export class ForgetOrganization extends Domain.Rewrite(
  "ForgetOrganization",
  { of: Organization, delete: true },
  $I.named("ForgetOrganization", { description: "Delete the founding and administrator count of one organization" })
) {
  /** Prove pairs Vitest and native module loads by tag. Its source loader does not read rewriteName. */
  static readonly tag = this.rewriteName
}
