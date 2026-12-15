-- Add itemRow.aisle, where on the floor an item is kept as the catalog's model holds it: empty for every row already
-- stored and for every item an import creates, until an edit gives it one (ItemEdited). Rebuilt as drizzle-kit writes
-- it, since the column brings a named check; no table refers to itemRow, no trigger or index is on it, and its foreign
-- key to organization resolves in this batch under defer_foreign_keys.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__new_itemRow` (
	`organizationId` text NOT NULL,
	`item` text NOT NULL,
	`createdBy` text NOT NULL,
	`importId` text NOT NULL,
	`confirm` text NOT NULL,
	`sourceRow` integer NOT NULL,
	`sourcePart` integer NOT NULL,
	`fields` text NOT NULL,
	`version` text NOT NULL,
	`aisle` text DEFAULT '' NOT NULL,
	CONSTRAINT `itemRow_pk` PRIMARY KEY(`organizationId`, `item`),
	CONSTRAINT `fk_itemRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "itemRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text' AND "organizationId" <> '' AND length("organizationId") <= 64),
	CONSTRAINT "itemRow_item_encoded" CHECK(typeof("item") = 'text' AND "item" <> '' AND length("item") <= 129),
	CONSTRAINT "itemRow_createdBy_encoded" CHECK(typeof("createdBy") = 'text'),
	CONSTRAINT "itemRow_importId_encoded" CHECK(typeof("importId") = 'text' AND "importId" <> '' AND length("importId") <= 64),
	CONSTRAINT "itemRow_confirm_encoded" CHECK(typeof("confirm") = 'text' AND "confirm" <> '' AND length("confirm") <= 64),
	CONSTRAINT "itemRow_sourceRow_encoded" CHECK(typeof("sourceRow") = 'integer' AND "sourceRow" >= 1),
	CONSTRAINT "itemRow_sourcePart_encoded" CHECK(typeof("sourcePart") = 'integer' AND "sourcePart" >= 0),
	CONSTRAINT "itemRow_fields_encoded" CHECK(typeof("fields") = 'text' AND length("fields") <= 600000),
	CONSTRAINT "itemRow_version_encoded" CHECK(typeof("version") = 'text' AND "version" <> '' AND length("version") <= 64),
	CONSTRAINT "itemRow_aisle_encoded" CHECK(typeof("aisle") = 'text' AND length("aisle") <= 64),
	CONSTRAINT "itemRow_sourceRow_count" CHECK("sourceRow" >= 1),
	CONSTRAINT "itemRow_sourcePart_count" CHECK("sourcePart" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_itemRow`(`organizationId`, `item`, `createdBy`, `importId`, `confirm`, `sourceRow`, `sourcePart`, `fields`, `version`) SELECT `organizationId`, `item`, `createdBy`, `importId`, `confirm`, `sourceRow`, `sourcePart`, `fields`, `version` FROM `itemRow`;--> statement-breakpoint
DROP TABLE `itemRow`;--> statement-breakpoint
ALTER TABLE `__new_itemRow` RENAME TO `itemRow`;
