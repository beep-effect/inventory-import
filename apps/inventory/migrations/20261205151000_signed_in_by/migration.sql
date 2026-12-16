ALTER TABLE "activity" ADD COLUMN "operator" text CONSTRAINT "activity_operator_encoded" CHECK ("operator" IS NULL OR (typeof("operator") = 'text' AND "operator" <> '' AND length("operator") <= 200));
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "impersonatorName" text CONSTRAINT "session_impersonatorName_encoded" CHECK ("impersonatorName" IS NULL OR typeof("impersonatorName") = 'text');
