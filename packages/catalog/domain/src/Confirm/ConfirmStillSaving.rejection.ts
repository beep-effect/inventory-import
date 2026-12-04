/**
 * The draft rows did not catch up before the confirm's wait expired.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * The press must be answered as still saving. There is no confirm to send.
 *
 * @category errors
 */
export class ConfirmStillSaving extends Domain.Rejection(
  "ConfirmStillSaving",
  {},
  $I.named("ConfirmStillSaving", { description: "The draft rows are still saving changes this confirm needs" })
) {}
