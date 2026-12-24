/**
 * The Import part of an organization's departure.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Import } from "./Import.aggregate.ts"

/**
 * Delete one import and its review history
 *
 * **Details**
 *
 * This internal rewrite acts on a single instance. Its caller must establish ownership before supplying the key.
 * The rewrite alone cannot discover related instances or remove rows from another store.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link Import} for the state reset by the deletion
 * @category models
 */
export class ForgetImport extends Domain.Rewrite(
  "ForgetImport",
  { of: Import, delete: true },
  $I.named("ForgetImport", { description: "Delete one import and its review history" })
) {
  /** Prove pairs Vitest and native module loads by tag. Its source loader does not read rewriteName. */
  static readonly tag = this.rewriteName
}
