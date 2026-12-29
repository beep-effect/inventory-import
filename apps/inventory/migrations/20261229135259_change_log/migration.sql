-- Record every change to a stored item in commit order, for the comparison copy to follow.
--   changeLogEntry: one change each, its position never given twice (AUTOINCREMENT), also after it was pruned.
--   changeLogHead: where each organization's log stands, under a random source id that names this log.
-- An organization that already stores items gets a head at position 0: its items came before the log, so the copy reads
-- them by a scan and follows the log from there.
CREATE TABLE `changeLogEntry` (
	`position` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organizationId` text NOT NULL,
	`previousPosition` integer NOT NULL,
	`kind` text NOT NULL,
	`fields` text,
	`sku` text,
	CONSTRAINT `fk_changeLogEntry_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "changeLogEntry_position_encoded" CHECK(typeof("position") = 'integer' AND "position" >= 0),
	CONSTRAINT "changeLogEntry_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "changeLogEntry_previousPosition_encoded" CHECK(typeof("previousPosition") = 'integer' AND "previousPosition" >= 0),
	CONSTRAINT "changeLogEntry_kind_encoded" CHECK(typeof("kind") = 'text' AND "kind" IN ('Upsert', 'Delete')),
	CONSTRAINT "changeLogEntry_fields_encoded" CHECK("fields" IS NULL OR typeof("fields") = 'text'),
	CONSTRAINT "changeLogEntry_sku_encoded" CHECK("sku" IS NULL OR typeof("sku") = 'text')
);
--> statement-breakpoint
CREATE TABLE `changeLogHead` (
	`organizationId` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`position` integer NOT NULL,
	`acknowledged` integer NOT NULL,
	CONSTRAINT `fk_changeLogHead_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "changeLogHead_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "changeLogHead_source_encoded" CHECK(typeof("source") = 'text'),
	CONSTRAINT "changeLogHead_position_encoded" CHECK(typeof("position") = 'integer' AND "position" >= 0),
	CONSTRAINT "changeLogHead_acknowledged_encoded" CHECK(typeof("acknowledged") = 'integer' AND "acknowledged" >= 0)
);
--> statement-breakpoint
CREATE INDEX `changeLogEntry_org_position` ON `changeLogEntry` (`organizationId`,`position`);--> statement-breakpoint
INSERT INTO changeLogHead (organizationId, source, position, acknowledged)
SELECT organizationId, lower(hex(randomblob(16))), 0, 0 FROM (SELECT DISTINCT organizationId FROM itemRow);--> statement-breakpoint
-- The three triggers write an item's change in the statement that makes it, so both commit or neither does. An update
-- that leaves the record as it was (an aisle label alone, or a replay) records nothing. Only what the entry insert
-- just made is last_insert_rowid() when the head moves. A delete whose old record holds no SKU leaves it NULL, which
-- reads as an entry that cannot be decoded; it never refuses the delete.
-- A rebuild of itemRow drops these triggers and records nothing: it makes them again and gives every changeLogHead a
-- new source, so each copy is built again (docs/standards/tables.md, TB-14).
CREATE TRIGGER itemRow_change_insert AFTER INSERT ON itemRow BEGIN
  INSERT INTO changeLogHead (organizationId, source, position, acknowledged)
  SELECT new.organizationId, lower(hex(randomblob(16))), 0, 0
  WHERE NOT EXISTS (SELECT 1 FROM changeLogHead WHERE organizationId = new.organizationId);
  INSERT INTO changeLogEntry (organizationId, previousPosition, kind, fields, sku)
  SELECT organizationId, position, 'Upsert', new.fields, NULL FROM changeLogHead WHERE organizationId = new.organizationId;
  UPDATE changeLogHead SET position = last_insert_rowid() WHERE organizationId = new.organizationId; END;--> statement-breakpoint
CREATE TRIGGER itemRow_change_update AFTER UPDATE OF fields ON itemRow WHEN old.fields IS NOT new.fields BEGIN
  INSERT INTO changeLogHead (organizationId, source, position, acknowledged)
  SELECT new.organizationId, lower(hex(randomblob(16))), 0, 0
  WHERE NOT EXISTS (SELECT 1 FROM changeLogHead WHERE organizationId = new.organizationId);
  INSERT INTO changeLogEntry (organizationId, previousPosition, kind, fields, sku)
  SELECT organizationId, position, 'Upsert', new.fields, NULL FROM changeLogHead WHERE organizationId = new.organizationId;
  UPDATE changeLogHead SET position = last_insert_rowid() WHERE organizationId = new.organizationId; END;--> statement-breakpoint
CREATE TRIGGER itemRow_change_delete AFTER DELETE ON itemRow BEGIN
  INSERT INTO changeLogHead (organizationId, source, position, acknowledged)
  SELECT old.organizationId, lower(hex(randomblob(16))), 0, 0
  WHERE NOT EXISTS (SELECT 1 FROM changeLogHead WHERE organizationId = old.organizationId);
  INSERT INTO changeLogEntry (organizationId, previousPosition, kind, fields, sku)
  SELECT organizationId, position, 'Delete', NULL, json_extract(old.fields, '$.sku') FROM changeLogHead WHERE organizationId = old.organizationId;
  UPDATE changeLogHead SET position = last_insert_rowid() WHERE organizationId = old.organizationId; END;
