-- Add item.aisleLabel, where on the floor an item is kept: NULL for every item already stored, and for every item an
-- import creates, until an edit gives it one. Its derived check holds a label of 1 to 64 characters, and
-- item_aisleLabel_trimmed one with no white space at either end, as the label's schema reads it. On the pattern of
-- the item revision rebuild: every column and rowid is kept. importReplaced refers to item ON DELETE CASCADE: its rows
-- are saved first and put back once item is built again. Dropping item drops its search triggers and fires none: they
-- are made again after the items are back, and the search index is built again from the items by rowid.
PRAGMA defer_foreign_keys = true;

CREATE TABLE "importReplaced_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored" FROM "importReplaced";

CREATE TABLE "item_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "sku", "skuKey", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "importId", "batchId", "sourceRow", "sourcePart", "createdById", "createdBy", "createdAt", "revision", "updatedById", "updatedBy", "updatedAt" FROM "item";

DROP TABLE "item";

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
	`aisleLabel` text,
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
	CONSTRAINT "item_aisleLabel_encoded" CHECK("aisleLabel" IS NULL OR (typeof("aisleLabel") = 'text' AND "aisleLabel" <> '' AND length("aisleLabel") <= 64)),
	CONSTRAINT "item_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "item_batchId_encoded" CHECK(typeof("batchId") = 'text'),
	CONSTRAINT "item_sourceRow_encoded" CHECK(typeof("sourceRow") = 'integer'),
	CONSTRAINT "item_sourcePart_encoded" CHECK(typeof("sourcePart") = 'integer'),
	CONSTRAINT "item_createdById_encoded" CHECK(typeof("createdById") = 'text'),
	CONSTRAINT "item_createdBy_encoded" CHECK(typeof("createdBy") = 'text'),
	CONSTRAINT "item_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "item_revision_encoded" CHECK(typeof("revision") = 'integer' AND "revision" >= 1),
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
	CONSTRAINT "item_discontinuedOn_inactive" CHECK("discontinuedOn" IS NULL OR "isActive" = 0),
	CONSTRAINT "item_aisleLabel_trimmed" CHECK("aisleLabel" IS NULL OR "aisleLabel" = trim("aisleLabel", char(9, 10, 11, 12, 13, 32, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288, 65279)))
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
