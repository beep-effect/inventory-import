CREATE TABLE "subscription" (
	"id" text PRIMARY KEY,
	"plan" text NOT NULL,
	"referenceId" text NOT NULL,
	"stripeCustomerId" text,
	"stripeSubscriptionId" text,
	"status" text DEFAULT 'incomplete' NOT NULL,
	"periodStart" timestamp,
	"periodEnd" timestamp,
	"trialStart" timestamp,
	"trialEnd" timestamp,
	"cancelAtPeriodEnd" boolean DEFAULT false NOT NULL,
	"cancelAt" timestamp,
	"canceledAt" timestamp,
	"endedAt" timestamp,
	"seats" integer,
	"billingInterval" text,
	"stripeScheduleId" text,
	"createdAt" timestamp,
	"updatedAt" timestamp
);

--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "stripeCustomerId" text;

--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "stripeCustomerId" text;
