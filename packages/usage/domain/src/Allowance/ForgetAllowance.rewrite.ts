/**
 * The usage part of an organization's departure. Only the internal model can run this rewrite.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Allowance } from "./Allowance.aggregate.ts"

/**
 * Remove one organization's model calls and closed days
 *
 * **Details**
 *
 * The caller selects the organization by its {@link Allowance} key. Wait for the views to rebuild before treating
 * the operation as finished. Other organizations may still have days in the shared list for the daily job.
 *
 * decision: 2026-12-15-an-organization-that-leaves-takes-everything-of-its-own
 *
 * @see {@link Allowance} for the record the rewrite removes
 * @category models
 */
export class ForgetAllowance extends Domain.Rewrite(
  "ForgetAllowance",
  { of: Allowance, delete: true },
  $I.named("ForgetAllowance", { description: "Remove one organization's model calls and closed days" })
) {
  static readonly tag = this.rewriteName
}
