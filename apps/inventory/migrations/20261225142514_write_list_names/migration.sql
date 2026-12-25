-- An import's writes stage four lists: Keys, Items, Created and Suggestions. Nothing stages Sets or Clears, the row
-- decisions a save once carried, so the two names leave the checks of "importWriteList". A named check goes only by
-- building the table again. A list lives inside the one batch that stages it and deletes it, so the table is empty
-- between batches and is made new with no row copied: a row an older version left behind is dropped with it. No table
-- refers to "importWriteList", and no trigger or index is on it.
DROP TABLE "importWriteList";

CREATE TABLE `importWriteList` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`writeId` text NOT NULL,
	`list` text NOT NULL,
	`seq` integer NOT NULL,
	`piece` text NOT NULL,
	CONSTRAINT `importWriteList_pk` PRIMARY KEY(`organizationId`, `writeId`, `list`, `seq`),
	CONSTRAINT `fk_importWriteList_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importWriteList_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importWriteList_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text' OR typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importWriteList_importId_encoded" CHECK(typeof("importId") = 'text' OR typeof("importId") = 'text' OR typeof("importId") = 'text' OR typeof("importId") = 'text'),
	CONSTRAINT "importWriteList_writeId_encoded" CHECK(typeof("writeId") = 'text' OR typeof("writeId") = 'text' OR typeof("writeId") = 'text' OR typeof("writeId") = 'text'),
	CONSTRAINT "importWriteList_list_encoded" CHECK(typeof("list") = 'text' AND "list" IN ('Keys', 'Items', 'Created', 'Suggestions')),
	CONSTRAINT "importWriteList_seq_encoded" CHECK(typeof("seq") = 'integer' OR typeof("seq") = 'integer' OR typeof("seq") = 'integer' OR typeof("seq") = 'integer'),
	CONSTRAINT "importWriteList_piece_encoded" CHECK(typeof("piece") = 'text' OR typeof("piece") = 'text' OR typeof("piece") = 'text' OR typeof("piece") = 'text'),
	CONSTRAINT "importWriteList_list_known" CHECK("list" IN ('Keys', 'Items', 'Created', 'Suggestions'))
);
