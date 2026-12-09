/**
 * An organization's subscription, as the migrations store it: the row Stripe's webhook updates. The organization is
 * the customer. The plan name is whatever a later decision records; this table holds the state the webhook sends.
 *
 * @packageDocumentation
 */

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * `subscription`: one organization's plan state.
 *
 * @category models
 */
export const subscription = sqliteTable(
  "subscription",
  {
    id: text("id").primaryKey(),
    plan: text("plan").notNull(),
    referenceId: text("referenceId").notNull(),
    stripeCustomerId: text("stripeCustomerId"),
    stripeSubscriptionId: text("stripeSubscriptionId"),
    status: text("status").notNull().default("incomplete"),
    periodStart: date("periodStart"),
    periodEnd: date("periodEnd"),
    trialStart: date("trialStart"),
    trialEnd: date("trialEnd"),
    cancelAtPeriodEnd: integer("cancelAtPeriodEnd").notNull().default(0),
    cancelAt: date("cancelAt"),
    canceledAt: date("canceledAt"),
    endedAt: date("endedAt"),
    seats: integer("seats"),
    billingInterval: text("billingInterval"),
    stripeScheduleId: text("stripeScheduleId"),
    createdAt: date("createdAt"),
    updatedAt: date("updatedAt")
  },
  (table) => oauthChecks({ table: "subscription", columns: table })
)
