-- Add importSuggestion.score, the probability that a scored model suggestion's proposed fix is right: empty for every
-- suggestion already stored and for every suggestion no scoring call has scored. Rebuilt as drizzle-kit writes it,
-- since the column brings a named check; rowid is copied, no table refers to importSuggestion, no trigger or index is
-- on it, and its foreign keys resolve in this batch under defer_foreign_keys.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__new_importSuggestion` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`kind` text NOT NULL,
	`rowId` text NOT NULL,
	`rowNumber` integer,
	`field` text NOT NULL,
	`fromValue` text NOT NULL,
	`toValue` text NOT NULL,
	`columnIndex` integer,
	`madeBy` text NOT NULL,
	`model` text,
	`confidence` text NOT NULL,
	`basis` text NOT NULL,
	`askedById` text NOT NULL,
	`createdAt` text NOT NULL,
	`basisFormat` text,
	`score` real,
	CONSTRAINT `importSuggestion_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importSuggestion_organizationId_askedById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`askedById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importSuggestion_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importSuggestion_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT `importSuggestion_organizationId_importId_rowId_field_unique` UNIQUE(`organizationId`,`importId`,`rowId`,`field`),
	CONSTRAINT "importSuggestion_id_encoded" CHECK(typeof("id") = 'text' OR typeof("id") = 'text'),
	CONSTRAINT "importSuggestion_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importSuggestion_importId_encoded" CHECK(typeof("importId") = 'text' OR typeof("importId") = 'text'),
	CONSTRAINT "importSuggestion_kind_encoded" CHECK(typeof("kind") = 'text' AND "kind" IN ('Name', 'Category', 'Column')),
	CONSTRAINT "importSuggestion_rowId_encoded" CHECK(typeof("rowId") = 'text' OR typeof("rowId") = 'text'),
	CONSTRAINT "importSuggestion_rowNumber_encoded" CHECK("rowNumber" IS NULL OR typeof("rowNumber") = 'integer' OR typeof("rowNumber") = 'integer'),
	CONSTRAINT "importSuggestion_field_encoded" CHECK(typeof("field") = 'text' AND "field" IN ('sku', 'name', 'description', 'category', 'uom', 'unitCost', 'quantityOnHand', 'reorderPoint', 'isActive', 'lotTracked', 'tags', 'firstReceivedOn', 'discontinuedOn', 'dimensions', 'vendors')),
	CONSTRAINT "importSuggestion_fromValue_encoded" CHECK(typeof("fromValue") = 'text' OR typeof("fromValue") = 'text'),
	CONSTRAINT "importSuggestion_toValue_encoded" CHECK(typeof("toValue") = 'text' OR typeof("toValue") = 'text'),
	CONSTRAINT "importSuggestion_columnIndex_encoded" CHECK("columnIndex" IS NULL OR typeof("columnIndex") = 'integer' OR typeof("columnIndex") = 'integer'),
	CONSTRAINT "importSuggestion_madeBy_encoded" CHECK(typeof("madeBy") = 'text' AND "madeBy" IN ('Model', 'Rule')),
	CONSTRAINT "importSuggestion_model_encoded" CHECK("model" IS NULL OR typeof("model") = 'text' OR typeof("model") = 'text'),
	CONSTRAINT "importSuggestion_confidence_encoded" CHECK(typeof("confidence") = 'text' AND "confidence" IN ('Medium', 'Low')),
	CONSTRAINT "importSuggestion_basis_encoded" CHECK(typeof("basis") = 'text' OR typeof("basis") = 'text'),
	CONSTRAINT "importSuggestion_askedById_encoded" CHECK(typeof("askedById") = 'text' OR typeof("askedById") = 'text'),
	CONSTRAINT "importSuggestion_createdAt_encoded" CHECK(typeof("createdAt") = 'text' OR typeof("createdAt") = 'text'),
	CONSTRAINT "importSuggestion_basisFormat_encoded" CHECK("basisFormat" IS NULL OR (typeof("basisFormat") = 'text' AND "basisFormat" IN ('Case'))),
	CONSTRAINT "importSuggestion_score_encoded" CHECK("score" IS NULL OR typeof("score") = 'real' OR typeof("score") = 'real'),
	CONSTRAINT "importSuggestion_kind_known" CHECK("kind" IN ('Name', 'Category', 'Column')),
	CONSTRAINT "importSuggestion_madeBy_known" CHECK("madeBy" IN ('Model', 'Rule')),
	CONSTRAINT "importSuggestion_confidence_known" CHECK("confidence" IN ('Medium', 'Low')),
	CONSTRAINT "importSuggestion_score_probability" CHECK("score" IS NULL OR ("score" >= 0 AND "score" <= 1))
);
--> statement-breakpoint
INSERT INTO `__new_importSuggestion`(`rowid`, `id`, `organizationId`, `importId`, `kind`, `rowId`, `rowNumber`, `field`, `fromValue`, `toValue`, `columnIndex`, `madeBy`, `model`, `confidence`, `basis`, `askedById`, `createdAt`, `basisFormat`) SELECT `rowid`, `id`, `organizationId`, `importId`, `kind`, `rowId`, `rowNumber`, `field`, `fromValue`, `toValue`, `columnIndex`, `madeBy`, `model`, `confidence`, `basis`, `askedById`, `createdAt`, `basisFormat` FROM `importSuggestion`;--> statement-breakpoint
DROP TABLE `importSuggestion`;--> statement-breakpoint
ALTER TABLE `__new_importSuggestion` RENAME TO `importSuggestion`;
