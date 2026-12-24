/**
 * The Row part of an organization's departure.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Row } from "./Row.aggregate.ts"

/**
 * Delete one row and its decision history
 *
 * **Details**
 *
 * This internal rewrite acts on a single instance. Its caller must establish ownership before supplying the key.
 * The rewrite alone cannot discover related instances or remove rows from another store.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link Row} for the state reset by the deletion
 * @category models
 */
export class ForgetRow extends Domain.Rewrite(
  "ForgetRow",
  { of: Row, delete: true },
  $I.named("ForgetRow", { description: "Delete one row and its decision history" })
) {
  /** Prove pairs Vitest and native module loads by tag. Its source loader does not read rewriteName. */
  static readonly tag = this.rewriteName
}
