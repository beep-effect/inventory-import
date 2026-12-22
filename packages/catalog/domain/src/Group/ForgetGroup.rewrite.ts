/**
 * The Group part of an organization's departure.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Group } from "./Group.aggregate.ts"

/**
 * Delete one group action on the rows of an import
 *
 * **Details**
 *
 * This internal rewrite acts on a single instance. Its caller must establish ownership before supplying the key.
 * The rewrite alone cannot discover related instances or remove rows from another store.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link Group} for the state reset by the deletion
 * @category models
 */
export class ForgetGroup extends Domain.Rewrite(
  "ForgetGroup",
  { of: Group, delete: true },
  $I.named("ForgetGroup", { description: "Delete one group action on the rows of an import" })
) {
  /** Prove pairs Vitest and native module loads by tag. Its source loader does not read rewriteName. */
  static readonly tag = this.rewriteName
}
