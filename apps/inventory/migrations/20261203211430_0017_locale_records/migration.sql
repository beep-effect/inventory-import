ALTER TABLE `activity` ADD `fact` text;--> statement-breakpoint
ALTER TABLE `importBatch` ADD `locale` text;--> statement-breakpoint
ALTER TABLE `importBatch` ADD `catalogHash` text;--> statement-breakpoint
ALTER TABLE `importChange` ADD `basisFormat` text;--> statement-breakpoint
ALTER TABLE `importLineRow` ADD `fact` text;--> statement-breakpoint
ALTER TABLE `importOutcome` ADD `reasonFormat` text;--> statement-breakpoint
ALTER TABLE `importOutcomeRow` ADD `reasonFormat` text;--> statement-breakpoint
ALTER TABLE `importSuggestion` ADD `basisFormat` text;