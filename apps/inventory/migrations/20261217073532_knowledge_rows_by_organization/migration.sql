-- Read the knowledge model's rows by organization, and keep each proposal in a row of its own. knowledgeRow gains
-- organizationId, first in its key, so a query reads one organization's rows in SQL; knowledgeProposalRow holds one
-- row for each proposal of a work item beside the item's ProposalRows head in knowledgeRow, so no one row grows with
-- the number of proposals past D1's row limit. knowledgeRow is rebuilt empty, and knowledgeProjectionMarker is
-- emptied with it, so no marker names an event whose row is gone: the knowledge tables are empty wherever this runs
-- (staging included), and no stored row is carried in. Written without PRAGMA foreign_keys: no table refers to
-- knowledgeRow and it has no foreign key, trigger or index of its own.
CREATE TABLE `knowledgeProposalRow` (
	`organizationId` text NOT NULL,
	`stream` text NOT NULL,
	`proposalId` text NOT NULL,
	`state` text NOT NULL,
	CONSTRAINT `knowledgeProposalRow_pk` PRIMARY KEY(`organizationId`, `stream`, `proposalId`),
	CONSTRAINT "knowledgeProposalRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "knowledgeProposalRow_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "knowledgeProposalRow_proposalId_encoded" CHECK(typeof("proposalId") = 'text'),
	CONSTRAINT "knowledgeProposalRow_state_encoded" CHECK(typeof("state") = 'text')
);
--> statement-breakpoint
CREATE TABLE `__new_knowledgeRow` (
	`organizationId` text NOT NULL,
	`projection` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	`state` text NOT NULL,
	CONSTRAINT `knowledgeRow_pk` PRIMARY KEY(`organizationId`, `projection`, `stream`),
	CONSTRAINT "knowledgeRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "knowledgeRow_projection_encoded" CHECK(typeof("projection") = 'text'),
	CONSTRAINT "knowledgeRow_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "knowledgeRow_seq_encoded" CHECK(typeof("seq") = 'integer'),
	CONSTRAINT "knowledgeRow_state_encoded" CHECK(typeof("state") = 'text')
);
--> statement-breakpoint
DELETE FROM `knowledgeProjectionMarker`;--> statement-breakpoint
DROP TABLE `knowledgeRow`;--> statement-breakpoint
ALTER TABLE `__new_knowledgeRow` RENAME TO `knowledgeRow`;