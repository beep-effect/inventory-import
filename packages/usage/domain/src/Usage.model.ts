/**
 * The usage model: each organization's model calls, forty a UTC day, back together at midnight UTC (decisions 25, 26,
 * 27). One aggregate, the allowance; the view a member's screen follows; the history of each closed day; and the list of
 * days still to close, which the Worker's daily cron reads. It is hosted on Durable Objects by the
 * model's Worker and runs in memory under its stories and under Verify. The one thing not to break: a `sometimes`
 * rule says only that one sequence gets there, so nothing here may be said to be proved of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import * as Domain from "@alchemy.run/domain"

import { Allowance } from "./Allowance/Allowance.aggregate.ts"
import { AllowanceDays, DaysToClose } from "./Allowance/AllowanceDays.view.ts"
import { AllowanceToday } from "./Allowance/AllowanceToday.view.ts"
import { ForgetAllowance } from "./Allowance/ForgetAllowance.rewrite.ts"
import { UsageRecords } from "./Allowance/UsageRecords.view.ts"
import { $I } from "./internal/identity.ts"

/**
 * Each organization's model calls: forty a UTC day, back together at midnight UTC
 *
 * **Details**
 *
 * The usage model: one allowance of model calls per organization, and its count for the day.
 *
 * @category models
 */
export class Usage extends Domain.Model(
  "Usage",
  {
    aggregates: [Allowance],
    rewrites: [ForgetAllowance],
    views: [UsageRecords, AllowanceToday, AllowanceDays, DaysToClose],
    sometimes: {
      ACallCanBeTaken: (all) => A.some(all.Allowance, (allowance) => A.isReadonlyArrayNonEmpty(allowance.events))
    }
  },
  $I.named("Usage", { description: "Each organization's model calls: forty a UTC day, back together at midnight UTC" })
) {}
