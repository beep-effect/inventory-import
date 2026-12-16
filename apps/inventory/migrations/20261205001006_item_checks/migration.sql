-- Rebuild item, itemRow and itemRowCopy with their named checks, on 0008's pattern. Every column and rowid is kept.
-- importReplaced refers to item ON DELETE CASCADE: its rows are saved first and put back once item is built again, so
-- dropping item deletes nothing a replace kept. Other references to these tables use NO ACTION and resolve again
-- when the rows are back in this batch. Dropping item drops its search triggers and fires none: they are made again
-- after the items are back, and the search index is built again from the items by rowid, as 0008 did. A stored row
-- that breaks a new check stops the migration and changes nothing.
PRAGMA defer_foreign_keys = true;

CREATE TABLE "importReplaced_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored" FROM "importReplaced";

CREATE TABLE "item_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "sku", "skuKey", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "importId", "batchId", "sourceRow", "sourcePart", "createdById", "createdBy", "createdAt", "revision", "updatedById", "updatedBy", "updatedAt" FROM "item";

CREATE TABLE "itemRow_saved" AS SELECT rowid AS savedRowid, "organizationId", "item", "createdBy", "importId", "confirm", "sourceRow", "sourcePart", "fields", "version" FROM "itemRow";

CREATE TABLE "itemRowCopy_saved" AS SELECT rowid AS savedRowid, "organizationId", "item", "stream", "seq", "importId", "confirm", "replacedById", "fields", "version", "replacedBy", "restored" FROM "itemRowCopy";

DROP TABLE "item";

DROP TABLE "itemRow";

DROP TABLE "itemRowCopy";

CREATE TABLE `item` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`sku` text NOT NULL,
	`skuKey` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text NOT NULL,
	`uom` text NOT NULL,
	`unitCost` text NOT NULL,
	`quantityOnHand` integer DEFAULT 0 NOT NULL,
	`reorderPoint` integer,
	`isActive` integer DEFAULT 1 NOT NULL,
	`lotTracked` integer DEFAULT 0 NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`firstReceivedOn` text,
	`discontinuedOn` text,
	`dimensions` text,
	`vendors` text DEFAULT '[]' NOT NULL,
	`importId` text NOT NULL,
	`batchId` text NOT NULL,
	`sourceRow` integer NOT NULL,
	`sourcePart` integer DEFAULT 0 NOT NULL,
	`createdById` text NOT NULL,
	`createdBy` text NOT NULL,
	`createdAt` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updatedById` text,
	`updatedBy` text,
	`updatedAt` text,
	CONSTRAINT `item_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_item_organizationId_updatedById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`updatedById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_item_organizationId_createdById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`createdById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_item_organizationId_batchId_importBatch_organizationId_id_fk` FOREIGN KEY (`organizationId`,`batchId`) REFERENCES `importBatch`(`organizationId`,`id`),
	CONSTRAINT `fk_item_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_item_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT `item_organizationId_skuKey_unique` UNIQUE(`organizationId`,`skuKey`),
	CONSTRAINT "item_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "item_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "item_sku_encoded" CHECK(typeof("sku") = 'text'),
	CONSTRAINT "item_skuKey_encoded" CHECK(typeof("skuKey") = 'text'),
	CONSTRAINT "item_name_encoded" CHECK(typeof("name") = 'text' AND "name" <> '' AND length("name") <= 120),
	CONSTRAINT "item_description_encoded" CHECK("description" IS NULL OR typeof("description") = 'text'),
	CONSTRAINT "item_category_encoded" CHECK(typeof("category") = 'text' AND "category" IN ('RawMaterials', 'Components', 'FinishedGoods', 'Packaging', 'Supplies')),
	CONSTRAINT "item_uom_encoded" CHECK(typeof("uom") = 'text' AND "uom" IN ('EA', 'BX', 'KG', 'M', 'L')),
	CONSTRAINT "item_unitCost_encoded" CHECK(typeof("unitCost") = 'text'),
	CONSTRAINT "item_quantityOnHand_encoded" CHECK(typeof("quantityOnHand") = 'integer' AND "quantityOnHand" >= 0 AND "quantityOnHand" <= 999999999999),
	CONSTRAINT "item_reorderPoint_encoded" CHECK("reorderPoint" IS NULL OR (typeof("reorderPoint") = 'integer' AND "reorderPoint" >= 0 AND "reorderPoint" <= 999999999999)),
	CONSTRAINT "item_isActive_encoded" CHECK(typeof("isActive") = 'integer' AND "isActive" IN (0, 1)),
	CONSTRAINT "item_lotTracked_encoded" CHECK(typeof("lotTracked") = 'integer' AND "lotTracked" IN (0, 1)),
	CONSTRAINT "item_tags_encoded" CHECK(typeof("tags") = 'text'),
	CONSTRAINT "item_firstReceivedOn_encoded" CHECK("firstReceivedOn" IS NULL OR typeof("firstReceivedOn") = 'text'),
	CONSTRAINT "item_discontinuedOn_encoded" CHECK("discontinuedOn" IS NULL OR typeof("discontinuedOn") = 'text'),
	CONSTRAINT "item_dimensions_encoded" CHECK("dimensions" IS NULL OR typeof("dimensions") = 'text'),
	CONSTRAINT "item_vendors_encoded" CHECK(typeof("vendors") = 'text'),
	CONSTRAINT "item_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "item_batchId_encoded" CHECK(typeof("batchId") = 'text'),
	CONSTRAINT "item_sourceRow_encoded" CHECK(typeof("sourceRow") = 'integer'),
	CONSTRAINT "item_sourcePart_encoded" CHECK(typeof("sourcePart") = 'integer'),
	CONSTRAINT "item_createdById_encoded" CHECK(typeof("createdById") = 'text'),
	CONSTRAINT "item_createdBy_encoded" CHECK(typeof("createdBy") = 'text'),
	CONSTRAINT "item_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "item_revision_encoded" CHECK(typeof("revision") = 'integer'),
	CONSTRAINT "item_updatedById_encoded" CHECK("updatedById" IS NULL OR typeof("updatedById") = 'text'),
	CONSTRAINT "item_updatedBy_encoded" CHECK("updatedBy" IS NULL OR typeof("updatedBy") = 'text'),
	CONSTRAINT "item_updatedAt_encoded" CHECK("updatedAt" IS NULL OR typeof("updatedAt") = 'text'),
	CONSTRAINT "item_sku_format" CHECK("sku" GLOB '[A-Z][A-Z][A-Z]-[0-9][0-9][0-9][0-9]'),
	CONSTRAINT "item_skuKey_matches" CHECK("skuKey" = "sku"),
	CONSTRAINT "item_category_known" CHECK("category" IN ('RawMaterials', 'Components', 'FinishedGoods', 'Packaging', 'Supplies')),
	CONSTRAINT "item_uom_known" CHECK("uom" IN ('EA', 'BX', 'KG', 'M', 'L')),
	CONSTRAINT "item_unitCost_decimal" CHECK(typeof("unitCost") = 'text' AND "unitCost" NOT GLOB '*[^0-9.]*' AND (
    (instr("unitCost", '.') = 0 AND length("unitCost") BETWEEN 1 AND 12)
    OR (instr("unitCost", '.') BETWEEN 2 AND 13 AND instr(substr("unitCost", instr("unitCost", '.') + 1), '.') = 0
      AND length("unitCost") - instr("unitCost", '.') BETWEEN 1 AND 4))),
	CONSTRAINT "item_quantityOnHand_count" CHECK("quantityOnHand" >= 0),
	CONSTRAINT "item_reorderPoint_count" CHECK("reorderPoint" IS NULL OR "reorderPoint" >= 0),
	CONSTRAINT "item_isActive_bit" CHECK("isActive" IN (0, 1)),
	CONSTRAINT "item_lotTracked_bit" CHECK("lotTracked" IN (0, 1)),
	CONSTRAINT "item_revision_count" CHECK("revision" >= 1),
	CONSTRAINT "item_discontinuedOn_inactive" CHECK("discontinuedOn" IS NULL OR "isActive" = 0)
);

INSERT INTO "item" (rowid, "id", "organizationId", "sku", "skuKey", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "importId", "batchId", "sourceRow", "sourcePart", "createdById", "createdBy", "createdAt", "revision", "updatedById", "updatedBy", "updatedAt")
SELECT savedRowid, "id", "organizationId", "sku", "skuKey", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "importId", "batchId", "sourceRow", "sourcePart", "createdById", "createdBy", "createdAt", "revision", "updatedById", "updatedBy", "updatedAt" FROM "item_saved";

CREATE INDEX `item_org_sku` ON `item` (`organizationId`,"sku" COLLATE NOCASE,`id`);

CREATE INDEX `item_batch` ON `item` (`organizationId`,`batchId`,`sourceRow`,`sourcePart`);

CREATE INDEX `item_import` ON `item` (`organizationId`,`importId`,`sourceRow`,`sourcePart`);

CREATE TRIGGER item_search_insert AFTER INSERT ON item BEGIN
  INSERT INTO itemSearch (rowid, name, sku, description, organizationId, itemId)
  VALUES (new.rowid, new.name, new.sku, COALESCE(new.description, ''), new.organizationId, new.id); END;

CREATE TRIGGER item_search_update AFTER UPDATE OF name, sku, description ON item BEGIN
  UPDATE itemSearch SET name = new.name, sku = new.sku, description = COALESCE(new.description, '')
  WHERE rowid = old.rowid; END;

CREATE TRIGGER item_search_delete AFTER DELETE ON item BEGIN
  DELETE FROM itemSearch WHERE rowid = old.rowid; END;

-- The search index built again from the items as they now are, by rowid.
DELETE FROM itemSearch;

INSERT INTO itemSearch (rowid, name, sku, description, organizationId, itemId)
SELECT rowid, name, sku, COALESCE(description, ''), organizationId, id FROM item;

-- The copies a replace kept, back against the rebuilt items.
INSERT INTO "importReplaced" (rowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored")
SELECT savedRowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored" FROM "importReplaced_saved";

DROP TABLE "importReplaced_saved";

DROP TABLE "item_saved";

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
	CONSTRAINT "itemRow_sourceRow_count" CHECK("sourceRow" >= 1),
	CONSTRAINT "itemRow_sourcePart_count" CHECK("sourcePart" >= 0)
);

INSERT INTO "itemRow" (rowid, "organizationId", "item", "createdBy", "importId", "confirm", "sourceRow", "sourcePart", "fields", "version")
SELECT savedRowid, "organizationId", "item", "createdBy", "importId", "confirm", "sourceRow", "sourcePart", "fields", "version" FROM "itemRow_saved";

DROP TABLE "itemRow_saved";

CREATE TABLE `itemRowCopy` (
	`organizationId` text NOT NULL,
	`item` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	`importId` text NOT NULL,
	`confirm` text NOT NULL,
	`replacedById` text NOT NULL,
	`fields` text NOT NULL,
	`version` text NOT NULL,
	`replacedBy` text NOT NULL,
	`restored` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `itemRowCopy_pk` PRIMARY KEY(`organizationId`, `item`, `stream`, `seq`),
	CONSTRAINT `fk_itemRowCopy_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "itemRowCopy_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "itemRowCopy_item_encoded" CHECK(typeof("item") = 'text' AND "item" <> '' AND length("item") <= 129),
	CONSTRAINT "itemRowCopy_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "itemRowCopy_seq_encoded" CHECK(typeof("seq") = 'integer'),
	CONSTRAINT "itemRowCopy_importId_encoded" CHECK(typeof("importId") = 'text' AND "importId" <> '' AND length("importId") <= 64),
	CONSTRAINT "itemRowCopy_confirm_encoded" CHECK(typeof("confirm") = 'text' AND "confirm" <> '' AND length("confirm") <= 64),
	CONSTRAINT "itemRowCopy_replacedById_encoded" CHECK(typeof("replacedById") = 'text'),
	CONSTRAINT "itemRowCopy_fields_encoded" CHECK(typeof("fields") = 'text' AND length("fields") <= 600000),
	CONSTRAINT "itemRowCopy_version_encoded" CHECK(typeof("version") = 'text' AND "version" <> '' AND length("version") <= 64),
	CONSTRAINT "itemRowCopy_replacedBy_encoded" CHECK(typeof("replacedBy") = 'text' AND "replacedBy" <> '' AND length("replacedBy") <= 64),
	CONSTRAINT "itemRowCopy_restored_encoded" CHECK(typeof("restored") = 'integer' AND "restored" IN (0, 1)),
	CONSTRAINT "itemRowCopy_restored_bit" CHECK("restored" IN (0, 1))
);

INSERT INTO "itemRowCopy" (rowid, "organizationId", "item", "stream", "seq", "importId", "confirm", "replacedById", "fields", "version", "replacedBy", "restored")
SELECT savedRowid, "organizationId", "item", "stream", "seq", "importId", "confirm", "replacedById", "fields", "version", "replacedBy", "restored" FROM "itemRowCopy_saved";

CREATE INDEX `itemRowCopy_restoring` ON `itemRowCopy` (`organizationId`,`item`,`importId`,`restored`,`replacedBy`);

DROP TABLE "itemRowCopy_saved";
