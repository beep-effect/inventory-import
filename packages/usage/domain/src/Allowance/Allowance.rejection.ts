/**
 * The rejection both the allowance's command and its view return.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

/**
 * **Details**
 *
 * No allowance with this id is in the person's organization: a take from another organization's allowance, or a read
 * of its count, answered as not found, as the catalog answers another organization's import (`ImportNotFound`). The
 * site's Worker always names the actor's own organization, so only a bug there reaches this, and it has no sentence of
 * its own: with no `reason`, `sayError` says it in its words for an error that carries none.
 *
 * @category rejections
 * @since 0.0.0
 */
export class AllowanceNotFound extends Domain.Rejection(
  "AllowanceNotFound",
  {},
  { description: "No allowance with this id is in the person's organization", httpApiStatus: 404 }
) {}
