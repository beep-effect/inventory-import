-- Add itemRow.createdAt and itemRow.revision, when an item was created and how many times it has changed since, which
-- the Items page's queries read (ItemsPage, ItemFacets, ItemsBySku), with an index on the record's SKU and a search
-- index of its own. The rows already stored hold neither, so this empties them: the rows, their copies and the
-- ItemRows projection's markers together, and ItemRows' version 3 writes every row again from the model's history with
-- both. Rebuilt by hand, as a rebuild is: no table refers to itemRow, no trigger is on it before this file, its foreign
-- key to organization resolves in this batch under defer_foreign_keys, and with no row left there is no rowid to keep.
PRAGMA defer_foreign_keys = true;
DELETE FROM `projectionMarker` WHERE `projection` = 'ItemRows';
DELETE FROM `itemRowCopy`;
DROP TABLE `itemRow`;
CREATE TABLE `itemRow` (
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
	`createdAt` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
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
	CONSTRAINT "itemRow_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "itemRow_revision_encoded" CHECK(typeof("revision") = 'integer' AND "revision" >= 1),
	CONSTRAINT "itemRow_sourceRow_count" CHECK("sourceRow" >= 1),
	CONSTRAINT "itemRow_sourcePart_count" CHECK("sourcePart" >= 0)
);
CREATE INDEX `itemRow_org_sku` ON `itemRow` (`organizationId`,json_extract("fields", '$.sku') COLLATE NOCASE,`item`);
-- The Items page's search over the model's rows, as itemSearch is over today's items: a row here is the itemRow
-- row of the same rowid, written, changed and deleted only by the three triggers below, and every query of it also
-- says `organizationId = ?`. A rebuild of itemRow empties it and makes the triggers again.
CREATE VIRTUAL TABLE itemRowSearch USING fts5(
  name,
  sku,
  description,
  organizationId UNINDEXED,
  item UNINDEXED,
  tokenize = 'trigram remove_diacritics 1'
);
CREATE TRIGGER itemRow_search_insert AFTER INSERT ON itemRow BEGIN
  INSERT INTO itemRowSearch (rowid, name, sku, description, organizationId, item)
  VALUES (new.rowid, json_extract(new.fields, '$.name'), json_extract(new.fields, '$.sku'),
    COALESCE(json_extract(new.fields, '$.description'), ''), new.organizationId, new.item); END;
CREATE TRIGGER itemRow_search_update AFTER UPDATE OF fields ON itemRow BEGIN
  UPDATE itemRowSearch SET name = json_extract(new.fields, '$.name'), sku = json_extract(new.fields, '$.sku'),
    description = COALESCE(json_extract(new.fields, '$.description'), '')
  WHERE rowid = old.rowid; END;
CREATE TRIGGER itemRow_search_delete AFTER DELETE ON itemRow BEGIN
  DELETE FROM itemRowSearch WHERE rowid = old.rowid; END;
