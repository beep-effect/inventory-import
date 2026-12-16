-- Rebuild activity, confirmPlan, confirmPlanPiece and projectionMarker with their named checks, on 0008's pattern.
-- Every column and rowid is kept. confirmPlanPiece refers to confirmPlan ON DELETE CASCADE: both are saved before
-- either is dropped, and the piece is dropped first, so the cascade deletes nothing. Every other reference to or from
-- these tables uses NO ACTION and resolves again when the rows are back in this batch, under defer_foreign_keys. Each
-- table is saved by rowid, dropped before the tables it refers to, built again after them with its named checks,
-- filled back by rowid and its indexes made again. Dropping confirmPlan drops its generation trigger; it is made again
-- once the plans are back, so putting them back fires nothing. A stored row that breaks a new check stops the
-- migration and changes nothing. Drizzle cannot declare that confirmPlanPiece's reference waits for the end of the
-- batch, so that line is written as 0013 wrote it, DEFERRABLE INITIALLY DEFERRED, and a plan's pieces can still be
-- written before its header.
PRAGMA defer_foreign_keys = true;

CREATE TABLE "activity_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "actorId", "actorName", "action", "detail", "agent", "createdAt", "reference", "fact" FROM "activity";

CREATE TABLE "confirmPlan_saved" AS SELECT rowid AS savedRowid, "organizationId", "commandId", "importId", "stagedAt", "seen", "shown", "planAt", "digest", "generation", "kept" FROM "confirmPlan";

CREATE TABLE "projectionMarker_saved" AS SELECT rowid AS savedRowid, "organizationId", "projection", "stream", "seq", "importId" FROM "projectionMarker";

CREATE TABLE "confirmPlanPiece_saved" AS SELECT rowid AS savedRowid, "organizationId", "commandId", "kind", "position", "payload" FROM "confirmPlanPiece";

DROP TABLE "confirmPlanPiece";

DROP TABLE "projectionMarker";

DROP TABLE "confirmPlan";

DROP TABLE "activity";

CREATE TABLE `activity` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`agent` text,
	`createdAt` text NOT NULL,
	`reference` text,
	`fact` text,
	CONSTRAINT `activity_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_activity_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT `fk_activity_organizationId_actorId_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`actorId`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT "activity_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "activity_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "activity_actorId_encoded" CHECK(typeof("actorId") = 'text'),
	CONSTRAINT "activity_actorName_encoded" CHECK(typeof("actorName") = 'text' AND "actorName" <> '' AND length("actorName") <= 200),
	CONSTRAINT "activity_action_encoded" CHECK(typeof("action") = 'text' AND "action" <> '' AND length("action") <= 120),
	CONSTRAINT "activity_detail_encoded" CHECK(typeof("detail") = 'text' AND length("detail") <= 4000),
	CONSTRAINT "activity_agent_encoded" CHECK("agent" IS NULL OR (typeof("agent") = 'text' AND "agent" <> '' AND length("agent") <= 200)),
	CONSTRAINT "activity_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "activity_reference_encoded" CHECK("reference" IS NULL OR typeof("reference") = 'text'),
	CONSTRAINT "activity_fact_encoded" CHECK("fact" IS NULL OR typeof("fact") = 'text'),
	CONSTRAINT "activity_reference_trace" CHECK("reference" IS NULL OR (length("reference") = 32 AND "reference" NOT GLOB '*[^0-9a-f]*'))
);

INSERT INTO "activity" (rowid, "id", "organizationId", "actorId", "actorName", "action", "detail", "agent", "createdAt", "reference", "fact")
SELECT savedRowid, "id", "organizationId", "actorId", "actorName", "action", "detail", "agent", "createdAt", "reference", "fact" FROM "activity_saved";

CREATE INDEX `activity_org_createdAt` ON `activity` (`organizationId`,"createdAt" desc);

DROP TABLE "activity_saved";

CREATE TABLE `confirmPlan` (
	`organizationId` text NOT NULL,
	`commandId` text NOT NULL,
	`importId` text NOT NULL,
	`stagedAt` integer NOT NULL,
	`seen` integer NOT NULL,
	`shown` text NOT NULL,
	`planAt` integer NOT NULL,
	`digest` text NOT NULL,
	`generation` text,
	`kept` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `confirmPlan_pk` PRIMARY KEY(`organizationId`, `commandId`),
	CONSTRAINT `fk_confirmPlan_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "confirmPlan_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "confirmPlan_commandId_encoded" CHECK(typeof("commandId") = 'text'),
	CONSTRAINT "confirmPlan_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "confirmPlan_stagedAt_encoded" CHECK(typeof("stagedAt") = 'integer' AND "stagedAt" >= 0),
	CONSTRAINT "confirmPlan_seen_encoded" CHECK(typeof("seen") = 'integer'),
	CONSTRAINT "confirmPlan_shown_encoded" CHECK(typeof("shown") = 'text' AND length("shown") <= 200),
	CONSTRAINT "confirmPlan_planAt_encoded" CHECK(typeof("planAt") = 'integer'),
	CONSTRAINT "confirmPlan_digest_encoded" CHECK(typeof("digest") = 'text' AND length("digest") <= 200),
	CONSTRAINT "confirmPlan_generation_encoded" CHECK("generation" IS NULL OR (typeof("generation") = 'text' AND "generation" <> '')),
	CONSTRAINT "confirmPlan_kept_encoded" CHECK(typeof("kept") = 'integer' AND "kept" IN (0, 1)),
	CONSTRAINT "confirmPlan_stagedAt_count" CHECK("stagedAt" >= 0),
	CONSTRAINT "confirmPlan_kept_bit" CHECK("kept" IN (0, 1))
);

INSERT INTO "confirmPlan" (rowid, "organizationId", "commandId", "importId", "stagedAt", "seen", "shown", "planAt", "digest", "generation", "kept")
SELECT savedRowid, "organizationId", "commandId", "importId", "stagedAt", "seen", "shown", "planAt", "digest", "generation", "kept" FROM "confirmPlan_saved";

CREATE INDEX `confirmPlanExpiry` ON `confirmPlan` (`organizationId`,`stagedAt`,`commandId`) WHERE "confirmPlan"."kept" = 0;

CREATE TRIGGER confirmPlanGeneration
AFTER INSERT ON confirmPlan
WHEN NEW.generation IS NULL
BEGIN
  UPDATE confirmPlan SET generation = lower(hex(randomblob(16)))
  WHERE organizationId = NEW.organizationId AND commandId = NEW.commandId;
END;

DROP TABLE "confirmPlan_saved";

CREATE TABLE `projectionMarker` (
	`organizationId` text NOT NULL,
	`projection` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	`importId` text NOT NULL,
	CONSTRAINT `projectionMarker_pk` PRIMARY KEY(`organizationId`, `projection`, `stream`, `seq`),
	CONSTRAINT `fk_projectionMarker_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "projectionMarker_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "projectionMarker_projection_encoded" CHECK(typeof("projection") = 'text'),
	CONSTRAINT "projectionMarker_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "projectionMarker_seq_encoded" CHECK(typeof("seq") = 'integer'),
	CONSTRAINT "projectionMarker_importId_encoded" CHECK(typeof("importId") = 'text')
);

INSERT INTO "projectionMarker" (rowid, "organizationId", "projection", "stream", "seq", "importId")
SELECT savedRowid, "organizationId", "projection", "stream", "seq", "importId" FROM "projectionMarker_saved";

CREATE INDEX `projectionMarker_import` ON `projectionMarker` (`organizationId`,`projection`,`importId`);

DROP TABLE "projectionMarker_saved";

CREATE TABLE `confirmPlanPiece` (
	`organizationId` text NOT NULL,
	`commandId` text NOT NULL,
	`kind` text NOT NULL,
	`position` integer NOT NULL,
	`payload` text NOT NULL,
	CONSTRAINT `confirmPlanPiece_pk` PRIMARY KEY(`organizationId`, `commandId`, `kind`, `position`),
	FOREIGN KEY (organizationId, commandId) REFERENCES confirmPlan (organizationId, commandId)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
	CONSTRAINT "confirmPlanPiece_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "confirmPlanPiece_commandId_encoded" CHECK(typeof("commandId") = 'text' OR typeof("commandId") = 'text'),
	CONSTRAINT "confirmPlanPiece_kind_encoded" CHECK(typeof("kind") = 'text' AND "kind" IN ('Rows', 'Replacements')),
	CONSTRAINT "confirmPlanPiece_position_encoded" CHECK((typeof("position") = 'integer' AND "position" >= 0) OR (typeof("position") = 'integer' AND "position" >= 0)),
	CONSTRAINT "confirmPlanPiece_payload_encoded" CHECK(typeof("payload") = 'text' OR typeof("payload") = 'text'),
	CONSTRAINT "confirmPlanPiece_kind_known" CHECK("kind" IN ('Rows', 'Replacements')),
	CONSTRAINT "confirmPlanPiece_position_count" CHECK("position" >= 0)
);

INSERT INTO "confirmPlanPiece" (rowid, "organizationId", "commandId", "kind", "position", "payload")
SELECT savedRowid, "organizationId", "commandId", "kind", "position", "payload" FROM "confirmPlanPiece_saved";

DROP TABLE "confirmPlanPiece_saved";
